<?php

namespace Tests\Feature\Api;

use App\Jobs\DeleteStoredFile;
use App\Models\AuditLog;
use App\Models\Product;
use App\Models\ProductImage;
use App\Models\Role;
use App\Models\StorageCleanupTask;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Tests\TestCase;

class ProductImageManagementTest extends TestCase
{
    use RefreshDatabase;

    public function test_catalog_manager_can_upload_manage_and_delete_product_images(): void
    {
        Storage::fake('public');
        $actor = $this->userWithRole('catalog-manager');
        $product = Product::factory()->create(['sku' => 'TILE-42']);

        $first = $this->actingAs($actor)->postJson("/api/v1/admin/products/{$product->id}/images", [
            'image' => UploadedFile::fake()->image('tile.jpg', 800, 600), 'alt' => 'Manager text is ignored', 'sort_order' => 20,
        ])->assertCreated()->assertJsonPath('data.is_primary', true)->assertJsonPath('data.alt', 'TILE-42_1');
        $firstId = $first->json('data.id');
        $firstPath = ProductImage::query()->findOrFail($firstId)->path;
        $this->assertSame("product-images/{$product->id}/TILE-42_1.jpg", $firstPath);
        Storage::disk('public')->assertExists($firstPath);

        $second = $this->actingAs($actor)->postJson("/api/v1/admin/products/{$product->id}/images", [
            'image' => UploadedFile::fake()->image('tile-detail.png'), 'is_primary' => true,
        ])->assertCreated()->assertJsonPath('data.is_primary', true)->assertJsonPath('data.alt', 'TILE-42_2');
        $secondId = $second->json('data.id');
        $this->assertSame("product-images/{$product->id}/TILE-42_2.png", ProductImage::query()->findOrFail($secondId)->path);
        $this->assertDatabaseHas('product_images', ['id' => $firstId, 'is_primary' => false]);

        $third = $this->actingAs($actor)->post("/api/v1/admin/products/{$product->id}/images", [
            'image' => UploadedFile::fake()->image('tile-side.webp'), 'is_primary' => '0',
        ])->assertCreated()->assertJsonPath('data.is_primary', false)->assertJsonPath('data.alt', 'TILE-42_3');
        $this->assertMatchesRegularExpression(
            "#^product-images/{$product->id}/TILE-42_3\.(jpg|webp)$#",
            ProductImage::query()->findOrFail($third->json('data.id'))->path,
        );

        $product->update(['sku' => 'TILE-EDITED']);
        $this->actingAs($actor)->postJson("/api/v1/admin/products/{$product->id}/images", [
            'image' => UploadedFile::fake()->image('edited-sku.jpg'),
        ])->assertCreated()->assertJsonPath('data.alt', 'TILE-EDITED_1');

        $this->actingAs($actor)->patchJson("/api/v1/admin/products/{$product->id}/images/{$firstId}", [
            'is_primary' => true, 'alt' => 'Main image',
        ])->assertOk()->assertJsonPath('data.is_primary', true)->assertJsonPath('data.alt', 'Main image');
        $this->actingAs($actor)->patchJson("/api/v1/admin/products/{$product->id}/images/{$firstId}", [
            'is_primary' => false,
        ])->assertOk()->assertJsonPath('data.is_primary', false);
        $this->assertDatabaseHas('product_images', ['id' => $secondId, 'is_primary' => true]);
        $this->assertSame(1, ProductImage::query()->where('product_id', $product->id)->where('is_primary', true)->count());
        $this->actingAs($actor)->getJson("/api/v1/admin/products/{$product->id}/images")
            ->assertOk()->assertJsonPath('data.0.id', $secondId)->assertJsonPath('meta.per_page', 100);
        $this->actingAs($actor)->deleteJson("/api/v1/admin/products/{$product->id}/images/{$firstId}")->assertNoContent();

        $this->assertDatabaseMissing('product_images', ['id' => $firstId]);
        $cleanupTask = StorageCleanupTask::query()->where('disk', 'public')->where('path', $firstPath)->sole();
        (new DeleteStoredFile($cleanupTask->id))->handle();
        Storage::disk('public')->assertMissing($firstPath);
        $this->assertDatabaseHas('product_images', ['id' => $secondId, 'is_primary' => true]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'product.image-uploaded', 'entity_id' => $firstId]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'product.image-updated', 'entity_id' => $firstId]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'product.image-deleted', 'entity_id' => $firstId]);
    }

    public function test_product_image_upload_validates_access_and_parent_scope(): void
    {
        Storage::fake('public');
        $product = Product::factory()->create();
        $this->actingAs($this->userWithRole('analyst'))->getJson("/api/v1/admin/products/{$product->id}/images")->assertForbidden();
        $actor = $this->userWithRole('catalog-manager');

        $this->actingAs($actor)->postJson("/api/v1/admin/products/{$product->id}/images", [
            'image' => UploadedFile::fake()->create('document.pdf', 12, 'application/pdf'),
        ])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['image']]]);

        $other = Product::factory()->create();
        $image = ProductImage::query()->create(['product_id' => $other->id, 'path' => 'product-images/test.jpg', 'mime_type' => 'image/jpeg', 'size' => 1]);
        $this->actingAs($actor)->patchJson("/api/v1/admin/products/{$product->id}/images/{$image->id}", ['alt' => 'No access'])->assertNotFound();
    }

    public function test_database_allows_only_one_primary_image_per_product(): void
    {
        $product = Product::factory()->create();
        ProductImage::query()->create(['product_id' => $product->id, 'path' => 'product-images/primary.jpg', 'mime_type' => 'image/jpeg', 'size' => 1, 'is_primary' => true]);

        $this->expectException(QueryException::class);

        ProductImage::query()->create(['product_id' => $product->id, 'path' => 'product-images/another-primary.jpg', 'mime_type' => 'image/jpeg', 'size' => 1, 'is_primary' => true]);
    }

    public function test_reorder_returns_the_full_gallery_and_saves_the_first_image_as_primary(): void
    {
        $actor = $this->userWithRole('catalog-manager');
        $product = Product::factory()->create();
        [$first, $second] = $this->gallery($product);
        $url = "/api/v1/admin/products/{$product->id}/images/order";
        $payload = ['image_ids' => [$second->id, $first->id]];

        $this->actingAs($actor)->putJson($url, $payload)->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $second->id)
            ->assertJsonPath('data.0.is_primary', true)
            ->assertJsonPath('data.0.sort_order', 0)
            ->assertJsonPath('data.0.alt', 'Detail')
            ->assertJsonPath('data.1.id', $first->id)
            ->assertJsonPath('data.1.is_primary', false)
            ->assertJsonPath('data.1.sort_order', 1);

        $this->assertDatabaseHas('product_images', ['id' => $second->id, 'sort_order' => 0, 'is_primary' => true]);
        $this->assertDatabaseHas('product_images', ['id' => $first->id, 'sort_order' => 1, 'is_primary' => false]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'product.image-updated', 'entity_id' => $first->id]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'product.image-updated', 'entity_id' => $second->id]);

        $this->putJson($url, $payload)->assertOk();
        $this->assertDatabaseCount('audit_logs', 2);
    }

    public function test_reorder_rejects_unauthorised_requests_and_invalid_or_stale_image_sets(): void
    {
        $product = Product::factory()->create();
        [$first, $second] = $this->gallery($product);
        [$foreign] = $this->gallery(Product::factory()->create());
        $url = "/api/v1/admin/products/{$product->id}/images/order";

        $this->actingAs($this->userWithRole('analyst'))
            ->putJson($url, ['image_ids' => [$second->id, $first->id]])->assertForbidden();

        $this->actingAs($this->userWithRole('catalog-manager'));
        foreach ([[], [$second->id], [$second->id, $second->id], [$second->id, $foreign->id],
            [$second->id, $first->id, $foreign->id], [1 => $second->id, 2 => $first->id],
            [$second->id, (string) $first->id], [$second->id, true]] as $ids) {
            $this->putJson($url, ['image_ids' => $ids])->assertUnprocessable()
                ->assertJsonPath('error.code', 'validation_failed');
        }

        $this->assertDatabaseHas('product_images', ['id' => $first->id, 'sort_order' => 20, 'is_primary' => true]);
        $this->assertDatabaseHas('product_images', ['id' => $second->id, 'sort_order' => 4, 'is_primary' => false]);
        $this->assertDatabaseCount('audit_logs', 0);
    }

    public function test_reorder_rolls_back_order_primary_image_and_audit_on_write_failure(): void
    {
        $actor = $this->userWithRole('catalog-manager');
        $product = Product::factory()->create();
        [$first, $second] = $this->gallery($product);
        AuditLog::creating(function (AuditLog $log) use ($second): void {
            if ($log->entity_id === $second->id) {
                throw new RuntimeException('Simulated gallery audit write failure.');
            }
        });

        $this->actingAs($actor)->putJson("/api/v1/admin/products/{$product->id}/images/order", [
            'image_ids' => [$second->id, $first->id],
        ])->assertInternalServerError();

        $this->assertDatabaseHas('product_images', ['id' => $first->id, 'sort_order' => 20, 'is_primary' => true]);
        $this->assertDatabaseHas('product_images', ['id' => $second->id, 'sort_order' => 4, 'is_primary' => false]);
        $this->assertDatabaseCount('audit_logs', 0);
    }

    /** @return array{ProductImage, ProductImage} */
    private function gallery(Product $product): array
    {
        return [
            $product->images()->create(['path' => "product-images/{$product->id}/primary.jpg", 'mime_type' => 'image/jpeg', 'size' => 1, 'sort_order' => 20, 'is_primary' => true]),
            $product->images()->create(['path' => "product-images/{$product->id}/detail.jpg", 'mime_type' => 'image/jpeg', 'size' => 1, 'sort_order' => 4, 'alt' => 'Detail']),
        ];
    }

    private function userWithRole(string $slug): User
    {
        $this->seed(RoleSeeder::class);
        $this->seed(PermissionSeeder::class);
        $user = User::factory()->create();
        $user->roles()->attach(Role::query()->where('slug', $slug)->sole());

        return $user;
    }
}
