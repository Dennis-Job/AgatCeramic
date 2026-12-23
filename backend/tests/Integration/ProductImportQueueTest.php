<?php

namespace Tests\Integration;

use App\Models\Attribute;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductCollection;
use App\Services\ProductExportService;
use App\Services\ProductImportTemplateService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\DataProvider;

class ProductImportQueueTest extends ProductImportQueueTestCase
{
    public function test_generic_preflight_reports_all_errors_without_catalogue_writes(): void
    {
        $category = Category::factory()->create(['sku_prefix' => '7']);
        $sku = $this->skuCounter();
        $import = $this->upload($category, [
            ['name' => 'Valid preflight tile', 'slug' => 'valid-preflight'],
            ['name' => 'Unknown category', 'slug' => 'unknown-category', 'category_id' => 999999],
            ['name' => 'Invalid price', 'slug' => 'invalid-price', 'price' => -1],
        ]);
        $this->runWorker();

        $this->assertCompleted($import, created: 0, failed: 2, total: 3);
        $this->assertDatabaseCount('products', 0);
        $this->assertSame($sku, $this->skuCounter());
        $this->assertSame(0, $this->productAudits($import)->count());
        $this->assertSame(0, $import->items()->count());
        $this->importStatus($import)->assertJsonCount(2, 'data.row_errors')
            ->assertJsonPath('data.row_errors.0.row', 3)->assertJsonPath('data.row_errors.1.row', 4);
        $this->assertPrivateErrorReport($import, ['Unknown category', 'Invalid price']);
        $this->assertDuplicateDeliveryIsHarmless($import);
    }

    public function test_category_upload_rejects_wrong_template_before_dispatch(): void
    {
        $category = Category::factory()->create();
        $other = Category::factory()->create();
        $path = app(ProductImportTemplateService::class)->create($category, [
            ['name' => 'Rejected tile', 'unit' => 'Штука', 'price' => 25],
        ])['path'];
        $sku = $this->skuCounter();
        try {
            $this->actingAs($this->actor)->postJson('/api/v1/admin/products/import', [
                'category_id' => $other->id,
                'file' => new UploadedFile($path, 'wrong-category.xlsx', ProductExportService::CONTENT_TYPE, null, true),
            ])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['file']]]);
        } finally {
            unlink($path);
        }
        $this->assertSame(0, $this->queueSize());
        $this->assertDatabaseCount('products', 0);
        $this->assertDatabaseCount('product_imports', 0);
        $this->assertDatabaseCount('import_dispatch_tasks', 0);
        $this->assertDatabaseCount('audit_logs', 0);
        $this->assertSame($sku, $this->skuCounter());
    }

    public function test_generic_late_failure_restores_product_attributes_urls_and_audit(): void
    {
        $source = Category::factory()->create(['uses_collections' => true]);
        $target = Category::factory()->create(['uses_collections' => false, 'sku_prefix' => '8']);
        $collection = ProductCollection::factory()->create();
        $attribute = Attribute::factory()->create(['slug' => 'queue-color', 'type' => 'text']);
        $source->attributes()->attach($attribute, ['is_required' => true]);
        $product = Product::factory()->create([
            'category_id' => $source->id, 'brand_id' => $collection->brand_id,
            'collection_id' => $collection->id, 'is_active' => true,
        ]);
        $value = $product->attributeValues()->create(['attribute_id' => $attribute->id, 'value' => 'white']);
        DB::table('seo_redirect_aliases')->insert(['product_id' => $product->id, 'source_path' => '/products/previous-queue-tile']);
        $before = $product->refresh()->getRawOriginal();
        $sku = $this->skuCounter();
        // Omitting collection_name preserves the assignment; its incompatibility is detected
        // by the writer after temporary deactivation and attribute/URL mutations.
        $import = $this->upload($target, [
            ['id' => $product->id, 'sku' => $product->sku, 'name' => 'Rejected move', 'slug' => 'rejected-move', 'brand_id' => $collection->brand_id, 'is_active' => true],
            ['name' => 'Valid after rejected move', 'slug' => 'valid-after-move'],
        ]);
        $this->runWorker();

        $this->assertCompleted($import, created: 1, failed: 1);
        $this->assertSame($before, $product->refresh()->getRawOriginal());
        $this->assertSame('white', $value->refresh()->value);
        $this->assertSame(['/products/previous-queue-tile'], DB::table('seo_redirect_aliases')
            ->where('product_id', $product->id)->pluck('source_path')->all());
        $this->assertSame($sku + 1, $this->skuCounter());
        $this->assertSame(['failed', 'completed'], $import->items()->orderBy('row_number')->pluck('status')->all());
        $this->assertSame(1, $this->productAudits($import)->count());
        $this->assertSame('Valid after rejected move', $this->productAudits($import)->sole()->entity_snapshot['name']);
        $this->importStatus($import)->assertJsonPath('data.row_errors.0.row', 2);
        $this->assertStringContainsString('category does not support collections', $import->rowErrors()->sole()->messages[0]);
        $this->assertPrivateErrorReport($import, ['Rejected move']);
        $this->assertDuplicateDeliveryIsHarmless($import);
    }

    public function test_category_late_name_conflict_rolls_back_sku_attributes_and_audit(): void
    {
        $category = Category::factory()->create(['sku_prefix' => '7']);
        $attribute = Attribute::factory()->create(['slug' => 'queue-color', 'name' => 'Цвет', 'type' => 'text']);
        $category->attributes()->attach($attribute);
        $existing = Product::factory()->create(['name' => 'Existing queue tile']);
        $before = $existing->refresh()->getRawOriginal();
        $sku = $this->skuCounter();
        // Test-only PostgreSQL trigger makes the duplicate visible after SKU allocation.
        DB::unprepared("
            CREATE FUNCTION queue_test_name_conflict() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
                IF NEW.name = 'Conflicting queue tile' THEN
                    UPDATE products SET name = 'CONFLICTING QUEUE TILE' WHERE id = {$existing->id};
                END IF;
                RETURN NEW;
            END $$;
            CREATE TRIGGER queue_test_name_conflict AFTER INSERT ON products
                FOR EACH ROW EXECUTE FUNCTION queue_test_name_conflict();
        ");
        try {
            $import = $this->upload($category, [
                ['name' => 'Conflicting queue tile', 'unit' => 'Штука', 'price' => 25, 'attribute.queue-color' => 'white'],
                ['name' => 'Valid after conflict', 'unit' => 'Штука', 'price' => 25, 'attribute.queue-color' => 'gray'],
            ], template: true);
            $this->runWorker();
        } finally {
            DB::unprepared('DROP TRIGGER queue_test_name_conflict ON products; DROP FUNCTION queue_test_name_conflict();');
        }

        $this->assertCompleted($import, created: 1, failed: 1);
        $this->assertSame($before, $existing->refresh()->getRawOriginal());
        $this->assertDatabaseMissing('products', ['name' => 'Conflicting queue tile']);
        $saved = Product::query()->where('name', 'Valid after conflict')->sole();
        $this->assertSame('7'.str_pad((string) $sku, 6, '0', STR_PAD_LEFT), $saved->sku);
        $this->assertSame($sku + 1, $this->skuCounter());
        $this->assertSame('gray', $saved->attributeValues()->sole()->value);
        $this->assertDatabaseCount('product_attribute_values', 1);
        $this->assertSame(1, $this->productAudits($import)->count());
        $this->assertSame($saved->id, $this->productAudits($import)->sole()->entity_id);
        $this->importStatus($import)->assertJsonPath('data.row_errors.0.row', 2);
        $this->assertStringContainsString('наименованием уже существует', $import->rowErrors()->sole()->messages[0]);
        $this->assertPrivateErrorReport($import, ['Conflicting queue tile']);
        $this->assertDuplicateDeliveryIsHarmless($import);
    }

    public function test_category_edit_never_creates_for_missing_or_unknown_sku(): void
    {
        $category = Category::factory()->create(['sku_prefix' => '7']);
        $product = Product::factory()->create(['category_id' => $category->id, 'is_active' => false]);
        $sku = $this->skuCounter();
        $import = $this->upload($category, [
            ['sku' => null, 'name' => 'Missing queue SKU', 'unit' => 'Штука', 'price' => 25],
            ['sku' => '7999999', 'name' => 'Unknown queue SKU', 'unit' => 'Штука', 'price' => 25],
            ['sku' => $product->sku, 'name' => 'Updated queue tile', 'unit' => 'Штука', 'price' => 99],
        ], template: true, editing: true);
        $this->runWorker();

        $this->assertCompleted($import, created: 0, updated: 1, failed: 2);
        $this->assertDatabaseCount('products', 1);
        $this->assertSame($sku, $this->skuCounter());
        $this->assertSame('Updated queue tile', $product->refresh()->name);
        $this->assertSame('99.00', $product->price);
        $this->assertSame(1, $this->productAudits($import)->where('action', 'product.updated')->count());
        $this->assertPrivateErrorReport($import, ['Missing queue SKU', 'Unknown queue SKU']);
    }

    #[DataProvider('collectionChanges')]
    public function test_generic_worker_preserves_changes_and_clears_collection(bool $includeColumn, ?string $cell, ?string $expected): void
    {
        $category = Category::factory()->create(['uses_collections' => true]);
        $original = ProductCollection::factory()->create(['name' => 'Queue original']);
        $other = ProductCollection::factory()->create(['brand_id' => $original->brand_id, 'name' => 'Queue other']);
        $product = Product::factory()->create([
            'category_id' => $category->id, 'brand_id' => $original->brand_id,
            'collection_id' => $original->id, 'is_active' => false,
        ]);
        $sku = $this->skuCounter();
        $import = $this->upload($category, [[
            'id' => $product->id, 'sku' => $product->sku, 'name' => 'Collection queue tile',
            'slug' => $product->slug, 'brand_id' => $original->brand_id, 'collection_name' => $cell,
        ]], extraHeaders: $includeColumn ? ['collection_name'] : []);
        $this->runWorker();

        $this->assertCompleted($import, created: 0, updated: 1);
        $this->assertSame(match ($expected) {
            'original' => $original->id, 'other' => $other->id, default => null,
        }, $product->refresh()->collection_id);
        $this->assertSame($sku, $this->skuCounter());
        $this->assertSame(1, $this->productAudits($import)->count());
        $this->assertDuplicateDeliveryIsHarmless($import);
    }

    public static function collectionChanges(): iterable
    {
        yield 'preserve omitted field' => [false, null, 'original'];
        yield 'change collection' => [true, 'Queue other', 'other'];
        yield 'clear collection' => [true, null, null];
    }
}
