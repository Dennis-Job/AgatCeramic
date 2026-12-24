<?php

namespace Tests\Feature\Services;

use App\Models\Product;
use App\Models\User;
use App\Services\AuditLogService;
use App\Services\ProductExportService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use InvalidArgumentException;
use RuntimeException;
use Tests\TestCase;

class ProductExportFailureTest extends TestCase
{
    use RefreshDatabase;

    private string $exportStorage;

    protected function setUp(): void
    {
        parent::setUp();
        $this->exportStorage = sys_get_temp_dir().'/product-export-test-'.bin2hex(random_bytes(8));
        File::makeDirectory($this->exportStorage.'/app', recursive: true);
        $this->app->useStoragePath($this->exportStorage);
    }

    protected function tearDown(): void
    {
        try {
            File::deleteDirectory($this->exportStorage);
        } finally {
            parent::tearDown();
        }
    }

    public function test_failure_during_product_streaming_removes_partial_workbook_without_a_success_audit(): void
    {
        $actor = User::factory()->create();
        Product::factory()->create(['sku' => '0001']);
        $broken = Product::factory()->create(['sku' => '0002']);
        $broken->images()->create([
            'disk' => 'missing-export-disk', 'path' => 'products/missing.jpg',
            'mime_type' => 'image/jpeg', 'size' => 100, 'is_primary' => true, 'sort_order' => 0,
        ]);

        try {
            app(ProductExportService::class)->create(['sort' => 'sku', 'direction' => 'asc'], $actor);
            $this->fail('The unavailable image disk must interrupt the export.');
        } catch (InvalidArgumentException $exception) {
            $this->assertStringContainsString('missing-export-disk', $exception->getMessage());
        }

        $this->assertSame([], glob($this->exportStorage.'/app/*'));
        $this->assertDatabaseMissing('audit_logs', ['action' => 'product.exported']);
    }

    public function test_audit_failure_removes_the_completed_workbook_and_preserves_the_original_exception(): void
    {
        $actor = User::factory()->create();
        Product::factory()->create();
        $failure = new RuntimeException('Synthetic audit failure');
        $this->mock(AuditLogService::class)->shouldReceive('record')->once()
            ->withArgs(function ($user, $action, $entity, $metadata) use ($actor): bool {
                // Windows tempnam truncates the requested filename prefix.
                $this->assertCount(1, glob($this->exportStorage.'/app/*'));

                return $user->is($actor) && $action === 'product.exported' && $entity === null
                    && $metadata === ['affected_records' => 1];
            })->andThrow($failure);

        try {
            app(ProductExportService::class)->create([], $actor);
            $this->fail('An export must not succeed without its audit record.');
        } catch (RuntimeException $exception) {
            $this->assertSame($failure, $exception, $exception->getMessage());
        }

        $this->assertSame([], glob($this->exportStorage.'/app/*'));
    }
}
