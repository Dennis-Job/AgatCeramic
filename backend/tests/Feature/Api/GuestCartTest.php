<?php

namespace Tests\Feature\Api;

use App\Models\Cart;
use App\Models\CartItem;
use App\Models\Product;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schema;
use Tests\Concerns\CreatesGuestCarts;
use Tests\TestCase;

class GuestCartTest extends TestCase
{
    use CreatesGuestCarts;
    use RefreshDatabase;

    public function test_guest_can_explicitly_create_a_cart_without_storing_its_bearer_token(): void
    {
        $this->freezeTime();
        $this->app['env'] = 'local'; // Exercise the CSRF middleware normally bypassed in tests.
        config(['sanctum.stateful' => ['localhost:3000']]);

        $response = $this->withHeaders(['Origin' => 'http://localhost:3000', 'Referer' => 'http://localhost:3000/'])
            ->postJson('/api/v1/cart')
            ->assertCreated()
            ->assertHeaderContains('Cache-Control', 'no-store')
            ->assertJsonPath('data.items', [])
            ->assertJsonStructure(['data' => ['identifier', 'created_at', 'updated_at']]);

        $identifier = $response->json('data.identifier');
        $hash = hash_hmac('sha256', $identifier, (string) config('cart.token_hmac_key'));

        $this->assertMatchesRegularExpression('/^[a-f0-9]{64}$/', $identifier);
        $this->assertDatabaseCount('carts', 1);
        $this->assertDatabaseHas('carts', ['token_hash' => $hash]);
        $this->assertTrue(Cart::query()->sole()->expires_at->isSameSecond(now()->addHours((int) config('cart.empty_ttl_hours'))));
        $this->assertNotSame($identifier, $hash);
        $this->assertFalse(Schema::hasColumn('carts', 'token'));
    }

    public function test_legacy_get_still_creates_a_guest_cart_in_compatibility_mode(): void
    {
        config(['cart.legacy_get_creates' => true]);
        $legacy = $this->getJson('/api/v1/cart')
            ->assertOk()
            ->assertHeaderContains('Cache-Control', 'no-store')
            ->assertJsonStructure(['data' => ['identifier', 'items']]);

        config(['cart.legacy_get_creates' => false]);
        $token = $legacy->json('data.identifier');
        $this->withHeader('X-Cart-Token', $token)
            ->getJson('/api/v1/cart')
            ->assertOk()
            ->assertJsonPath('data.identifier', $token);

        $this->assertDatabaseCount('carts', 1);
    }

    public function test_read_only_cart_get_and_head_without_a_token_never_create_a_cart(): void
    {
        config(['cart.legacy_get_creates' => false]);

        $this->getJson('/api/v1/cart')
            ->assertNotFound()
            ->assertHeaderContains('Cache-Control', 'no-store')
            ->assertJsonPath('error.code', 'not_found');
        $this->getJson('/api/v1/cart?cart_token='.str_repeat('a', 64))->assertNotFound();
        $this->json('HEAD', '/api/v1/cart')->assertNotFound();

        config(['cart.legacy_get_creates' => true]);
        $this->json('HEAD', '/api/v1/cart')->assertNotFound();
        $this->assertDatabaseCount('carts', 0);
    }

    public function test_guest_recovers_only_a_live_cart_owned_by_its_identifier(): void
    {
        config(['cart.legacy_get_creates' => false]);
        $resolved = $this->createGuestCart();
        $expiresAt = $resolved->cart->expires_at;

        $this->withHeader('X-Cart-Token', $resolved->token)
            ->getJson('/api/v1/cart')
            ->assertOk()
            ->assertHeaderContains('Cache-Control', 'no-store')
            ->assertJsonPath('data.identifier', $resolved->token);

        $this->assertSame(1, Cart::query()->count());
        $this->assertEquals($expiresAt, $resolved->cart->refresh()->expires_at);

        $resolved->cart->update(['expires_at' => now()->subSecond()]);
        $this->withHeader('X-Cart-Token', $resolved->token)
            ->getJson('/api/v1/cart')
            ->assertNotFound()
            ->assertHeaderContains('Cache-Control', 'no-store');

        $this->assertDatabaseCount('carts', 1);
    }

    public function test_unknown_or_malformed_cart_identifier_is_not_accepted(): void
    {
        config(['cart.legacy_get_creates' => false]);

        $this->withHeader('X-Cart-Token', bin2hex(random_bytes(32)))
            ->getJson('/api/v1/cart')
            ->assertNotFound()
            ->assertJsonPath('error.code', 'not_found');

        $this->withHeader('X-Cart-Token', 'not-a-cart-token')
            ->getJson('/api/v1/cart')
            ->assertUnprocessable()
            ->assertHeaderContains('Cache-Control', 'no-store')
            ->assertJsonPath('error.code', 'validation_failed');

        $this->withHeader('X-Cart-Token', '')
            ->getJson('/api/v1/cart')
            ->assertUnprocessable();

        $this->assertSame(0, Cart::query()->count());
    }

    public function test_guest_can_add_update_and_remove_cart_items_with_ttl_transitions(): void
    {
        $this->app['env'] = 'local'; // Exercise the CSRF middleware normally bypassed in tests.
        config(['sanctum.stateful' => ['localhost:3000']]);
        $this->withHeaders(['Origin' => 'http://localhost:3000', 'Referer' => 'http://localhost:3000/']);

        $this->freezeTime();
        config(['cart.empty_ttl_hours' => 2, 'cart.abandoned_ttl_days' => 3]);
        $resolved = $this->createGuestCart();
        $cart = $resolved->cart;
        $product = Product::factory()->create(['price' => '1990.00', 'stock_quantity' => 5, 'is_on_sale' => true]);

        $created = $this->withHeader('X-Cart-Token', $resolved->token)
            ->postJson('/api/v1/cart/items', ['product_id' => $product->id, 'quantity' => 2])
            ->assertCreated()
            ->assertJsonPath('data.product_id', $product->id)
            ->assertJsonPath('data.quantity', 2)
            ->assertJsonPath('data.unit_price', '1990.00')
            ->assertJsonPath('data.line_total', '3980.00')
            ->assertJsonPath('data.product.name', $product->name);
        $itemId = $created->json('data.id');
        $this->assertTrue($cart->fresh()->expires_at->isSameSecond(now()->addDays((int) config('cart.abandoned_ttl_days'))));

        $this->withHeader('X-Cart-Token', $resolved->token)
            ->postJson('/api/v1/cart/items', ['product_id' => $product->id, 'quantity' => 1])
            ->assertOk()
            ->assertJsonPath('data.id', $itemId)
            ->assertJsonPath('data.quantity', 3);

        $this->withHeader('X-Cart-Token', $resolved->token)
            ->patchJson("/api/v1/cart/items/{$itemId}", ['quantity' => 4])
            ->assertOk()
            ->assertJsonPath('data.quantity', 4)
            ->assertJsonPath('data.line_total', '7960.00');

        $this->withHeader('X-Cart-Token', $resolved->token)
            ->getJson('/api/v1/cart')
            ->assertOk()
            ->assertJsonPath('data.items.0.id', $itemId)
            ->assertJsonPath('data.items.0.quantity', 4);

        $product->update(['is_active' => false, 'price' => null]);

        $this->withHeader('X-Cart-Token', $resolved->token)
            ->getJson('/api/v1/cart')
            ->assertOk()
            ->assertJsonPath('data.items.0.unit_price', null)
            ->assertJsonPath('data.items.0.line_total', null);

        $this->withHeader('X-Cart-Token', $resolved->token)
            ->deleteJson("/api/v1/cart/items/{$itemId}")
            ->assertNoContent();

        $this->assertDatabaseMissing('cart_items', ['id' => $itemId]);
        $this->assertTrue($cart->fresh()->expires_at->isSameSecond(now()->addHours((int) config('cart.empty_ttl_hours'))));
    }

    public function test_guest_cart_item_writes_require_a_live_owned_cart_and_available_quantity(): void
    {
        $resolved = $this->createGuestCart();
        $otherResolved = $this->createGuestCart();
        $cart = $resolved->cart;
        $product = Product::factory()->create(['stock_quantity' => 2, 'is_on_sale' => true]);
        $item = CartItem::query()->create(['cart_id' => $cart->id, 'product_id' => $product->id, 'quantity' => 1]);
        $inactiveProduct = Product::factory()->create(['is_active' => false, 'stock_quantity' => 10]);

        $this->postJson('/api/v1/cart/items', ['product_id' => $product->id, 'quantity' => 1])->assertUnprocessable();
        $this->withHeader('X-Cart-Token', $resolved->token)
            ->postJson('/api/v1/cart/items', ['product_id' => $product->id, 'quantity' => 2])
            ->assertUnprocessable()
            ->assertJsonMissingPath('error.details.available_quantity');
        $this->patchJson("/api/v1/cart/items/{$item->id}", ['quantity' => 3])
            ->assertUnprocessable()
            ->assertJsonPath('error.details.available_quantity.0', '2');
        $product->update(['stock_quantity' => 0]);
        $this->patchJson("/api/v1/cart/items/{$item->id}", ['quantity' => 2])
            ->assertUnprocessable()
            ->assertJsonPath('error.details.available_quantity.0', '0');
        $this->withHeader('X-Cart-Token', $resolved->token)
            ->postJson('/api/v1/cart/items', ['product_id' => $inactiveProduct->id, 'quantity' => 1])
            ->assertUnprocessable();

        $largeStockProduct = Product::factory()->create(['stock_quantity' => 10000, 'is_on_sale' => true]);
        $this->withHeader('X-Cart-Token', $resolved->token)
            ->postJson('/api/v1/cart/items', ['product_id' => $largeStockProduct->id, 'quantity' => 9999])
            ->assertCreated();
        $this->withHeader('X-Cart-Token', $resolved->token)
            ->postJson('/api/v1/cart/items', ['product_id' => $largeStockProduct->id, 'quantity' => 1])
            ->assertUnprocessable();

        $this->withHeader('X-Cart-Token', $otherResolved->token)
            ->patchJson("/api/v1/cart/items/{$item->id}", ['quantity' => 1])
            ->assertNotFound();
        $this->withHeader('X-Cart-Token', $otherResolved->token)
            ->deleteJson("/api/v1/cart/items/{$item->id}")
            ->assertNotFound();

        $cart->update(['expires_at' => now()->subSecond()]);
        $this->withHeader('X-Cart-Token', $resolved->token)
            ->postJson('/api/v1/cart/items', ['product_id' => $product->id, 'quantity' => 1])
            ->assertNotFound();
        $this->assertDatabaseHas('cart_items', ['id' => $item->id, 'quantity' => 1]);
    }

    public function test_regular_and_discounted_products_can_be_added_updated_and_checked_out(): void
    {
        foreach ([false, true] as $onSale) {
            $resolved = $this->createGuestCart();
            $product = Product::factory()->create(['is_on_sale' => $onSale, 'price' => '125.50', 'stock_quantity' => 10]);
            $this->withHeader('X-Cart-Token', $resolved->token);
            $itemId = $this->postJson('/api/v1/cart/items', ['product_id' => $product->id, 'quantity' => 1])
                ->assertCreated()->json('data.id');
            $this->patchJson('/api/v1/cart/items/'.$itemId, ['quantity' => 2])
                ->assertOk()->assertJsonPath('data.quantity', 2);
            $this->withHeader('Idempotency-Key', 'sale-flag-checkout-'.($onSale ? 'discounted' : 'regular'))
                ->postJson('/api/v1/orders', [
                    'customer_name' => 'Иван Петров',
                    'customer_phone' => '+79991234567',
                    'customer_email' => 'ivan@example.test',
                    'delivery_address' => 'Москва, улица Пример, дом 1',
                ])->assertCreated()->assertJsonPath('data.total_amount', '251.00')
                ->assertJsonPath('data.items.0.product_id', $product->id);
            $this->assertSame($onSale, $product->fresh()->is_on_sale);
        }
    }

    public function test_cart_rechecks_activity_category_and_price_and_rejects_fractional_sale_units(): void
    {
        $resolved = $this->createGuestCart();
        $product = Product::factory()->create(['is_on_sale' => true, 'stock_quantity' => 10, 'unit' => 'square_meter']);
        $this->withHeader('X-Cart-Token', $resolved->token);
        $itemId = $this->postJson('/api/v1/cart/items', ['product_id' => $product->id, 'quantity' => 1])->assertCreated()->json('data.id');

        $product->update(['is_active' => false]);
        $this->postJson('/api/v1/cart/items', ['product_id' => $product->id, 'quantity' => 1])->assertUnprocessable();
        $this->patchJson('/api/v1/cart/items/'.$itemId, ['quantity' => 2])
            ->assertUnprocessable()
            ->assertJsonMissingPath('error.details.available_quantity');
        $product->update(['is_active' => true]);
        $product->category->update(['is_active' => false]);
        $this->postJson('/api/v1/cart/items', ['product_id' => $product->id, 'quantity' => 1])->assertUnprocessable();
        $this->patchJson('/api/v1/cart/items/'.$itemId, ['quantity' => 2])->assertUnprocessable();
        $product->category->update(['is_active' => true]);
        $price = $product->price;
        $product->update(['price' => null]);
        $this->postJson('/api/v1/cart/items', ['product_id' => $product->id, 'quantity' => 1])->assertUnprocessable();
        $this->patchJson('/api/v1/cart/items/'.$itemId, ['quantity' => 2])->assertUnprocessable();
        $product->update(['price' => $price]);
        $this->postJson('/api/v1/cart/items', ['product_id' => $product->id, 'quantity' => 1.25])->assertUnprocessable();
        $this->patchJson('/api/v1/cart/items/'.$itemId, ['quantity' => 1.25])->assertUnprocessable();
        $this->assertDatabaseHas('cart_items', ['id' => $itemId, 'quantity' => 1]);
    }

    public function test_cleanup_is_bounded_idempotent_and_visible_to_operations(): void
    {
        Cart::factory()->count(3)->create(['expires_at' => now()->subMinute()]);
        $live = Cart::factory()->create(['expires_at' => now()->addMinute()]);

        $this->assertSame(1, Artisan::call('cart:prune', ['--limit' => 0]));
        $this->assertSame(4, Cart::query()->count());
        $this->assertSame(0, Artisan::call('cart:prune', ['--limit' => 2]));
        $this->assertStringContainsString('Deleted 2 expired guest cart(s); 1 remain eligible.', Artisan::output());
        $this->assertDatabaseHas('carts', ['id' => $live->id]);
        $this->assertSame(2, Cart::query()->count());

        $this->assertSame(0, Artisan::call('cart:prune', ['--limit' => 2]));
        $this->assertSame(1, Cart::query()->count());
        $this->assertSame(0, Artisan::call('cart:prune', ['--limit' => 2]));
        $this->assertSame(1, Cart::query()->count());
    }

    public function test_scheduler_registers_guest_cart_cleanup(): void
    {
        $commands = collect(app(Schedule::class)->events())
            ->map(static fn ($event): string => (string) $event->command);

        $this->assertTrue($commands->contains(static fn (string $command): bool => str_contains($command, 'cart:prune')));
    }
}
