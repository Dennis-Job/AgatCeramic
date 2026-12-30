<?php

namespace Tests\Feature\Api;

use App\Jobs\ProcessProductImport;
use App\Models\Attribute;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductCollection;
use App\Models\ProductImport;
use App\Models\Role;
use App\Models\User;
use App\Services\GenericProductImportService;
use App\Services\ImportLifecycleService;
use App\Services\ProductCollectionImportResolver;
use App\Services\ProductImportService;
use App\Services\ProductImportTemplateService;
use App\Support\ProductWorkbookSchema;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Illuminate\Validation\ValidationException;
use OpenSpout\Common\Entity\Row;
use OpenSpout\Reader\XLSX\Reader;
use OpenSpout\Writer\XLSX\Writer;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class ProductCollectionImportTest extends TestCase
{
    use RefreshDatabase;

    public function test_resolver_distinguishes_missing_blank_alias_and_conflict(): void
    {
        [$category, $brand, $collection, $product] = $this->catalog();
        $resolver = app(ProductCollectionImportResolver::class);
        $this->assertSame([], $resolver->resolve([], $category, $brand, $product, 2));
        $this->assertSame(['collection_id' => null], $resolver->resolve(['collection_name' => ''], $category, $brand, $product, 2));
        $this->assertSame(['collection_id' => $collection->id], $resolver->resolve(['attribute.kollektsiya' => $collection->name], $category, $brand, $product, 2));

        $this->expectException(ValidationException::class);
        $resolver->resolve(['collection_name' => $collection->name, 'attribute.kollektsiya' => 'Другая'], $category, $brand, $product, 2);
    }

    public function test_import_uses_canonical_collection_and_leaves_archived_value_untouched(): void
    {
        [$category, $brand, $collection, $product] = $this->catalog();
        $attribute = Attribute::factory()->create(['name' => 'Коллекция', 'slug' => 'kollektsiya', 'type' => 'string']);
        $category->attributes()->attach($attribute, ['is_required' => true]);
        $product->attributeValues()->create(['attribute_id' => $attribute->id, 'value' => 'Архив']);
        $rows = app(ProductImportTemplateService::class)->editingRows($category);
        $this->assertSame($collection->name, $rows[0]['collection_name']);
        $this->assertArrayNotHasKey('attribute.kollektsiya', $rows[0]);
        $row = $rows[0];
        $row['collection_name'] = '';
        app(ProductImportService::class)->createTemplateRow($this->actor(), $category, $row, 2, true);
        $this->assertNull($product->refresh()->collection_id);
        $this->assertSame('Архив', $product->attributeValues()->sole()->value);
    }

    public function test_unknown_collection_or_wrong_brand_rejects_without_creating_records(): void
    {
        [$category, $brand, , $product] = $this->catalog();
        $resolver = app(ProductCollectionImportResolver::class);
        foreach ([$brand, null, Brand::factory()->create()] as $candidate) {
            try {
                $resolver->resolve(['collection_name' => 'Неизвестная'], $category, $candidate, $product, 2);
                $this->fail('Invalid collection must be rejected.');
            } catch (ValidationException $exception) {
                $this->assertStringContainsString('Строка 2:', $exception->errors()['file'][0]);
            }
        }
        $this->assertDatabaseCount('product_collections', 1);
    }

    /** @param array<string, ?string> $collectionCells */
    #[DataProvider('collectionChanges')]
    public function test_generic_queue_applies_collection_from_its_saved_plan(
        array $collectionCells,
        ?string $expectedCollection,
        bool $unassigned = false,
        bool $create = false,
        bool $archivedAttribute = true,
    ): void {
        [$category, $brand, $original, $product] = $this->catalog();
        ProductCollection::factory()->for(Brand::factory())->create(['name' => 'Весна']);
        $other = ProductCollection::factory()->for($brand)->create(['name' => 'Весна']);
        if ($archivedAttribute) {
            $archived = Attribute::factory()->create(['name' => 'Коллекция', 'slug' => 'kollektsiya', 'type' => 'string']);
            $category->attributes()->attach($archived, ['is_required' => true]);
            $product->attributeValues()->create(['attribute_id' => $archived->id, 'value' => 'Архив']);
        }
        if ($unassigned) {
            $product->update(['collection_id' => null]);
        }

        $actor = $this->actor();
        $import = $this->uploadGenericImport($actor, [[
            'id' => $create ? null : $product->id,
            'sku' => $create ? null : $product->sku,
            'name' => 'Плитка из XLSX',
            'slug' => $create ? 'new-collection-tile' : $product->slug,
            'category_id' => $category->id,
            'brand_id' => $brand->id,
            ...$collectionCells,
        ]]);

        $started = app(ImportLifecycleService::class)->startProductImport($import->id);
        $this->assertNotNull($started);
        $this->assertFalse(app(GenericProductImportService::class)->initialize($started, Storage::disk('local')->path($import->path)));
        $item = $import->items()->sole();
        $this->assertSame('pending', $item->status);
        $collectionIds = [$original->name => $original->id, $other->name => $other->id];
        $expectedId = $expectedCollection === null ? null : $collectionIds[$expectedCollection];
        if ($collectionCells === []) {
            $this->assertArrayNotHasKey('collection_id', $item->payload);
        } else {
            $this->assertArrayHasKey('collection_id', $item->payload);
            $this->assertSame($expectedId, $item->payload['collection_id']);
        }

        $this->runQueuedImport($import);

        $result = Product::query()->where('name', 'Плитка из XLSX')->sole();
        $this->assertSame($create ? 'new-collection-tile' : $product->slug, $result->slug);
        $this->assertSame($expectedId, $result->collection_id);
        if ($archivedAttribute) {
            $this->assertSame('Архив', $product->attributeValues()->sole()->value);
        } else {
            $this->assertDatabaseCount('attributes', 0);
            $this->assertDatabaseCount('product_attribute_values', 0);
        }
        $this->assertSame('completed', $item->refresh()->status);
        $this->importStatus($actor, $import)
            ->assertJsonPath('data.total_rows', 1)
            ->assertJsonPath('data.processed_rows', 1)
            ->assertJsonPath('data.created_rows', $create ? 1 : 0)
            ->assertJsonPath('data.updated_rows', $create ? 0 : 1)
            ->assertJsonPath('data.failed_rows', 0)
            ->assertJsonPath('data.row_errors', [])
            ->assertJsonPath('data.has_error_file', false);
    }

    /** @return array<string, array{array<string, ?string>, ?string, 2?: bool, 3?: bool, 4?: bool}> */
    public static function collectionChanges(): array
    {
        return [
            'no column preserves assignment' => [[], 'Аллея'],
            'blank cell clears assignment' => [['collection_name' => null], null],
            'name assigns collection' => [['collection_name' => 'Аллея'], 'Аллея', true],
            'name changes collection' => [['collection_name' => 'Весна'], 'Весна'],
            'create with collection' => [['collection_name' => 'Весна'], 'Весна', false, true],
            'legacy alias changes collection' => [['attribute.kollektsiya' => 'Весна'], 'Весна'],
            'matching columns change collection' => [['collection_name' => 'Весна', 'attribute.kollektsiya' => 'Весна'], 'Весна'],
            'legacy alias assigns without archived attribute' => [['attribute.kollektsiya' => 'Весна'], 'Весна', true, false, false],
            'legacy alias changes without archived attribute' => [['attribute.kollektsiya' => 'Весна'], 'Весна', false, false, false],
            'legacy alias creates without archived attribute' => [['attribute.kollektsiya' => 'Весна'], 'Весна', false, true, false],
            'legacy alias clears without archived attribute' => [['attribute.kollektsiya' => null], null, false, false, false],
            'matching columns without archived attribute' => [['collection_name' => 'Весна', 'attribute.kollektsiya' => 'Весна'], 'Весна', false, false, false],
        ];
    }

    #[DataProvider('archivedAttributeCatalogs')]
    public function test_generic_queue_reports_invalid_collections_without_changing_products(bool $archivedAttribute): void
    {
        [$category, $brand, $original, $product] = $this->catalog();
        if ($archivedAttribute) {
            Attribute::factory()->create(['name' => 'Коллекция', 'slug' => 'kollektsiya', 'type' => 'string']);
        }
        ProductCollection::factory()->for(Brand::factory())->create(['name' => 'Чужая']);
        ProductCollection::factory()->for($brand)->create(['name' => 'Закрытая', 'is_active' => false]);

        $actor = $this->actor();
        $common = ['category_id' => $category->id, 'brand_id' => $brand->id];
        $import = $this->uploadGenericImport($actor, [
            [...$common, 'id' => $product->id, 'name' => 'Допустимая строка', 'slug' => $product->slug, 'collection_name' => null, 'attribute.kollektsiya' => null],
            [...$common, 'name' => 'Разные колонки', 'slug' => 'conflicting-collection', 'collection_name' => $original->name, 'attribute.kollektsiya' => 'Чужая'],
            [...$common, 'name' => 'Чужой бренд', 'slug' => 'foreign-collection', 'collection_name' => 'Чужая', 'attribute.kollektsiya' => 'Чужая'],
            [...$common, 'name' => 'Недоступная коллекция', 'slug' => 'inactive-collection', 'collection_name' => 'Закрытая', 'attribute.kollektsiya' => 'Закрытая'],
        ]);

        $this->runQueuedImport($import);

        $this->assertDatabaseHas('products', ['id' => $product->id, 'name' => $product->name, 'collection_id' => $original->id]);
        $this->assertDatabaseCount('products', 1);
        $this->assertDatabaseCount('product_collections', 3);
        $this->assertFalse($import->items()->exists());
        $status = $this->importStatus($actor, $import)
            ->assertJsonPath('data.total_rows', 4)
            ->assertJsonPath('data.processed_rows', 4)
            ->assertJsonPath('data.created_rows', 0)
            ->assertJsonPath('data.updated_rows', 0)
            ->assertJsonPath('data.failed_rows', 3)
            ->assertJsonPath('data.has_error_file', true)
            ->assertJsonCount(3, 'data.row_errors');

        $reportRows = [['Строка Excel', 'Товар', 'Ошибки']];
        foreach (['разные значения', 'коллекция «Чужая» не найдена', 'коллекция «Закрытая» не найдена'] as $index => $message) {
            $error = $status->json("data.row_errors.{$index}");
            $this->assertSame($index + 3, $error['row']);
            $this->assertStringContainsString($message, $error['messages'][0]);
            $reportRows[] = [$error['row'], $error['name'], implode("\n", $error['messages'])];
        }
        $this->assertSame($reportRows, $this->errorReportRows($actor, $import));
    }

    /** @return array<string, array{bool}> */
    public static function archivedAttributeCatalogs(): array
    {
        return ['with archived attribute' => [true], 'without archived attribute' => [false]];
    }

    public function test_legacy_collection_alias_does_not_allow_unknown_attributes(): void
    {
        [$category, $brand, $collection, $product] = $this->catalog();
        $import = $this->uploadGenericImport($this->actor(), [[
            'id' => $product->id, 'name' => 'Не должно сохраниться', 'slug' => $product->slug,
            'category_id' => $category->id, 'brand_id' => $brand->id,
            'attribute.kollektsiya' => $collection->name, 'attribute.unknown' => 'Значение',
        ]]);

        try {
            $this->runQueuedImport($import);
            $this->fail('Unknown attributes must be rejected before importing products.');
        } catch (ValidationException $exception) {
            $this->assertSame(['Неизвестные характеристики: unknown.'], $exception->errors()['file']);
        }
        $this->assertSame($product->name, $product->fresh()->name);
        $this->assertDatabaseCount('products', 1);
        $this->assertFalse($import->items()->exists());
    }

    /** @param list<array<string, mixed>> $rows */
    private function uploadGenericImport(User $actor, array $rows): ProductImport
    {
        Storage::fake('local');
        Queue::fake([ProcessProductImport::class])->serializeAndRestore();
        $headers = array_values(array_unique([...ProductWorkbookSchema::REQUIRED_IMPORT_HEADERS, ...array_keys($rows[0])]));
        $file = UploadedFile::fake()->create('collections.xlsx');
        $writer = new Writer;
        $writer->openToFile($file->getPathname());
        $writer->addRow(Row::fromValues($headers));
        foreach ($rows as $row) {
            $values = $row + ['unit' => 'piece', 'price' => 10, 'stock_quantity' => 1, 'is_active' => false, 'is_on_sale' => false];
            $writer->addRow(Row::fromValues(array_map(static fn (string $header): mixed => $values[$header] ?? null, $headers)));
        }
        $writer->close();

        $response = $this->actingAs($actor)->post('/api/v1/admin/products/import', ['file' => $file])
            ->assertAccepted()->assertJsonPath('data.category_id', null);

        return ProductImport::query()->findOrFail($response->json('data.id'));
    }

    private function runQueuedImport(ProductImport $import): void
    {
        $job = Queue::pushed(ProcessProductImport::class)->sole();
        $this->assertSame($import->id, $job->productImportId);
        $this->app->call([$job, 'handle']);
    }

    private function importStatus(User $actor, ProductImport $import): TestResponse
    {
        return $this->actingAs($actor)->getJson("/api/v1/admin/product-imports/{$import->id}")
            ->assertOk()->assertJsonPath('data.status', 'completed');
    }

    /** @return list<list<mixed>> */
    private function errorReportRows(User $actor, ProductImport $import): array
    {
        $response = $this->actingAs($actor)->get("/api/v1/admin/product-imports/{$import->id}/errors")
            ->assertOk()->assertDownload("product-import-{$import->id}-errors.xlsx");
        $path = $response->baseResponse->getFile()->getPathname();
        $reader = new Reader;
        $reader->open($path);
        try {
            $rows = [];
            foreach ($reader->getSheetIterator() as $sheet) {
                foreach ($sheet->getRowIterator() as $row) {
                    $rows[] = $row->toArray();
                }
            }

            return $rows;
        } finally {
            $reader->close();
            unlink($path);
        }
    }

    /** @return array{Category, Brand, ProductCollection, Product} */
    private function catalog(): array
    {
        $category = Category::factory()->create(['uses_collections' => true]);
        $brand = Brand::factory()->create();
        $collection = ProductCollection::query()->create(['brand_id' => $brand->id, 'name' => 'Аллея', 'slug' => 'alleya', 'is_active' => true]);
        $product = Product::factory()->create(['category_id' => $category->id, 'brand_id' => $brand->id, 'collection_id' => $collection->id, 'is_active' => false]);

        return [$category, $brand, $collection, $product];
    }

    private function actor(): User
    {
        $this->seed([RoleSeeder::class, PermissionSeeder::class]);
        $user = User::factory()->create();
        $user->roles()->attach(Role::query()->where('slug', 'catalog-manager')->sole());

        return $user;
    }
}
