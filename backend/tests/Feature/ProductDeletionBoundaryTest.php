<?php

namespace Tests\Feature;

use App\Jobs\DeleteStoredFile;
use App\Models\AuditLog;
use App\Models\Product;
use App\Models\ProductGroup;
use App\Models\StorageCleanupTask;
use App\Models\User;
use App\Services\ProductManagementService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\TestCase;

class ProductDeletionBoundaryTest extends TestCase
{
    use RefreshDatabase;

    #[DataProvider('groupSizes')]
    public function test_late_delete_failure_restores_group_images_audit_and_cleanup_before_retry(int $size): void
    {
        Queue::fake();
        Storage::fake('public');
        $actor = User::factory()->create();
        $first = Product::factory()->create();
        $others = Product::factory()->count($size - 1)->create(['category_id' => $first->category_id, 'brand_id' => $first->brand_id]);
        $products = $others->prepend($first);
        $group = ProductGroup::factory()->create();
        $group->products()->attach($products->modelKeys());
        $path = "product-images/{$first->id}/main.jpg";
        Storage::disk('public')->put($path, 'image');
        $image = $first->images()->create(['disk' => 'public', 'path' => $path, 'mime_type' => 'image/jpeg', 'size' => 5, 'is_primary' => true]);
        $failDelete = true;
        Event::listen('eloquent.deleted: '.Product::class, function (Product $deleted) use ($first, &$failDelete): void {
            if ($deleted->id === $first->id && $failDelete) {
                $this->assertDatabaseMissing('products', ['id' => $first->id]);
                $this->assertDatabaseCount('storage_cleanup_tasks', 1);
                Queue::assertNothingPushed();
                throw new RuntimeException('Late product deletion failed.');
            }
        });
        $service = app(ProductManagementService::class);

        try {
            $service->delete($actor, $first);
            $this->fail('The late failure must abort product deletion.');
        } catch (RuntimeException $exception) {
            $this->assertSame('Late product deletion failed.', $exception->getMessage());
        }

        $this->assertDatabaseHas('products', ['id' => $first->id]);
        $this->assertDatabaseHas('product_images', ['id' => $image->id]);
        $this->assertDatabaseHas('product_groups', ['id' => $group->id]);
        $this->assertEqualsCanonicalizing($products->modelKeys(), $group->products()->pluck('products.id')->all());
        $this->assertDatabaseCount('audit_logs', 0);
        $this->assertDatabaseCount('storage_cleanup_tasks', 0);
        Storage::disk('public')->assertExists($path);
        Queue::assertNothingPushed();

        $failDelete = false;
        $service->delete($actor, $first);

        $this->assertDatabaseMissing('products', ['id' => $first->id]);
        $this->assertDatabaseMissing('product_images', ['id' => $image->id]);
        $this->assertDatabaseCount('storage_cleanup_tasks', 1);
        Queue::assertPushed(DeleteStoredFile::class, 1);
        $task = StorageCleanupTask::query()->sole();
        Queue::assertPushed(DeleteStoredFile::class, fn (DeleteStoredFile $job): bool => $job->cleanupTaskId === $task->id);
        Storage::disk('public')->assertExists($path);
        $this->assertGroupAudit($group, $products->pluck('sku')->all(), $first, $size);

        (new DeleteStoredFile($task->id))->handle();
        Storage::disk('public')->assertMissing($path);
        $this->assertSame('completed', $task->refresh()->status);
    }

    /** @param list<string|null> $originalSkus */
    private function assertGroupAudit(ProductGroup $group, array $originalSkus, Product $deleted, int $size): void
    {
        $this->assertDatabaseCount('audit_logs', 2);
        $productLog = AuditLog::query()->where('action', 'product.deleted')->sole();
        $this->assertSame($deleted->id, $productLog->entity_id);
        $this->assertSame($deleted->sku, data_get($productLog->entity_snapshot, 'sku'));
        $action = $size === 2 ? 'product-group.deleted' : 'product-group.updated';
        $groupLog = AuditLog::query()->where('action', $action)->sole();
        $this->assertSame($group->id, $groupLog->entity_id);
        $this->assertSame($deleted->id, data_get($groupLog->metadata, 'trigger_product_id'));

        if ($size === 2) {
            $this->assertDatabaseMissing('product_groups', ['id' => $group->id]);
            $this->assertEqualsCanonicalizing($originalSkus, data_get($groupLog->metadata, 'values.product_skus'));
        } else {
            $remaining = array_values(array_diff($originalSkus, [$deleted->sku]));
            $this->assertEqualsCanonicalizing($originalSkus, data_get($groupLog->metadata, 'changes.product_skus.before'));
            $this->assertEqualsCanonicalizing($remaining, data_get($groupLog->metadata, 'changes.product_skus.after'));
            $this->assertEqualsCanonicalizing($remaining, $group->products()->pluck('products.sku')->all());
        }
    }

    /** @return array<string, array{int}> */
    public static function groupSizes(): array
    {
        return ['dissolved group' => [2], 'surviving group' => [3]];
    }
}
