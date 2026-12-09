<?php

namespace Tests\Feature\Api;

use App\Models\ContactRequest;
use App\Models\Order;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminResponseCacheControlTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_lists_and_details_with_personal_data_cannot_be_cached(): void
    {
        $this->seed([RoleSeeder::class, PermissionSeeder::class]);
        $user = User::factory()->create();
        $user->roles()->attach(Role::query()->where('slug', 'order-manager')->firstOrFail());
        $order = Order::factory()->create();
        $contact = ContactRequest::factory()->create();

        $this->actingAs($user);

        foreach ([
            ['/api/v1/admin/orders', 'data.0.id', $order->id],
            ['/api/v1/admin/order-summaries?per_page=5', 'data.0.id', $order->id],
            ["/api/v1/admin/orders/{$order->id}", 'data.id', $order->id],
            ['/api/v1/admin/contact-requests', 'data.0.id', $contact->id],
            ["/api/v1/admin/contact-requests/{$contact->id}", 'data.id', $contact->id],
            ['/api/v1/admin/auth/me', 'data.email', $user->email],
        ] as [$path, $field, $value]) {
            $this->getJson($path)->assertOk()->assertJsonPath($field, $value)
                ->assertHeader('Cache-Control', 'no-store, private');
        }

        $this->json('HEAD', "/api/v1/admin/orders/{$order->id}")
            ->assertNoContent(200)->assertHeader('Cache-Control', 'no-store, private');
    }

    public function test_admin_responses_for_denied_requests_and_missing_routes_cannot_be_cached(): void
    {
        $this->getJson('/api/v1/admin/orders')
            ->assertUnauthorized()->assertHeader('Cache-Control', 'no-store, private');

        $this->actingAs(User::factory()->create())->getJson('/api/v1/admin/contact-requests')
            ->assertForbidden()->assertHeader('Cache-Control', 'no-store, private');

        $this->postJson('/api/v1/admin/auth/login', [])
            ->assertUnprocessable()->assertHeader('Cache-Control', 'no-store, private');

        foreach (['/api/v1/admin', '/api/v1/admin/missing-route'] as $path) {
            $this->getJson($path)->assertNotFound()->assertHeader('Cache-Control', 'no-store, private');
        }
    }

    public function test_public_catalog_and_cart_keep_their_own_cache_policies(): void
    {
        $this->getJson('/api/v1/catalog')->assertOk()->assertHeader('Cache-Control', 'no-cache, private');
        $this->postJson('/api/v1/cart')->assertCreated()->assertHeader('Cache-Control', 'no-store, private');
    }
}
