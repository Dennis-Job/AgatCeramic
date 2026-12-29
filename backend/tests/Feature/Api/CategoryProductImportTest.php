<?php

namespace Tests\Feature\Api;

use App\Jobs\ProcessProductImport;
use App\Models\Attribute;
use App\Models\AuditLog;
use App\Models\Category;
use App\Models\Permission;
use App\Models\Product;
use App\Models\ProductAttributeValue;
use App\Models\ProductGroup;
use App\Models\ProductImport;
use App\Models\Role;
use App\Models\User;
use App\Services\CategoryProductImportService;
use App\Services\ProductImportTemplateCategoryValidator;
use App\Services\ProductImportTemplateService;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use DOMDocument;
use DOMXPath;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;
use ZipArchive;

class CategoryProductImportTest extends TestCase
{
    use RefreshDatabase;

    #[DataProvider('invalidEditingSkus')]
    public function test_edit_template_rejects_invalid_sku_without_creating_products(mixed $sku, string $message): void
    {
        Storage::fake('local');
        Queue::fake();
        [$category] = $this->catalog();
        $otherCategory = Category::factory()->create(['sku_prefix' => '8']);
        $product = Product::factory()->create(['category_id' => $category->id, 'sku' => '7000001']);
        Product::factory()->create(['category_id' => $otherCategory->id, 'sku' => '8000001']);
        $before = Product::query()->orderBy('id')->get()->toArray();
        $import = $this->storedImport($this->actor(), $category, [
            $this->values('Новая плитка') + ['sku' => $sku],
        ], true);

        $this->app->call([new ProcessProductImport($import->id), 'handle']);

        $import->refresh();
        $this->assertSame('completed', $import->status);
        $this->assertSame(1, $import->processed_rows);
        $this->assertSame(0, $import->created_rows);
        $this->assertSame(0, $import->updated_rows);
        $this->assertSame(1, $import->failed_rows);
        $error = $import->rowErrors()->sole();
        $this->assertSame(2, $error->row_number);
        $this->assertSame('Новая плитка', $error->name);
        $this->assertSame(['Строка 2: '.$message], $error->messages);
        $this->assertArrayHasKey('sku', $error->values);
        $this->assertSame($before, Product::query()->orderBy('id')->get()->toArray());
        $this->assertSame('7000001', $product->fresh()->sku);
        $this->assertSame(0, AuditLog::query()->whereIn('action', ['product.created', 'product.updated'])->count());
    }

    /** @return iterable<string, array{mixed, string}> */
    public static function invalidEditingSkus(): iterable
    {
        $required = 'столбец SKU должен быть заполнен.';
        $unknown = 'SKU не относится к товару выбранной категории. Скачайте актуальный шаблон и не изменяйте SKU.';
        yield 'null SKU' => [null, $required];
        yield 'empty SKU' => ['', $required];
        yield 'whitespace SKU' => ['   ', $required];
        yield 'unknown text SKU' => ['9999999', $unknown];
        yield 'unknown numeric SKU' => [9999999, $unknown];
        yield 'cross-category SKU' => ['8000001', $unknown];
        yield 'leading zeros must not match another SKU' => ['07000001', $unknown];
    }

    #[DataProvider('validEditingSkus')]
    public function test_edit_template_updates_only_the_exact_sku_with_text_or_numeric_cells(string $sku, mixed $cell): void
    {
        Storage::fake('local');
        Queue::fake();
        [$category] = $this->catalog();
        $product = Product::factory()->create(['category_id' => $category->id, 'sku' => $sku]);
        $untouched = Product::factory()->create(['category_id' => $category->id, 'sku' => '7000002']);
        $before = $untouched->fresh()->toArray();
        $import = $this->storedImport($this->actor(), $category, [
            $this->values('Обновлённая плитка') + ['sku' => $cell],
        ], true);

        $this->app->call([new ProcessProductImport($import->id), 'handle']);

        $import->refresh();
        $this->assertSame('completed', $import->status);
        $this->assertSame(1, $import->processed_rows);
        $this->assertSame(1, $import->updated_rows);
        $this->assertSame(0, $import->created_rows);
        $this->assertSame(0, $import->failed_rows);
        $this->assertDatabaseCount('products', 2);
        $this->assertSame($sku, $product->refresh()->sku);
        $this->assertSame('Обновлённая плитка', $product->name);
        $this->assertSame('25.00', $product->price);
        $this->assertSame($before, $untouched->fresh()->toArray());
        $this->assertSame(0, AuditLog::query()->where('action', 'product.created')->count());
        $this->assertSame($product->id, AuditLog::query()->where('action', 'product.updated')->sole()->entity_id);
    }

    /** @return iterable<string, array{string, mixed}> */
    public static function validEditingSkus(): iterable
    {
        yield 'text SKU' => ['7000001', '7000001'];
        yield 'numeric SKU' => ['7000001', 7000001];
        yield 'legacy SKU with leading zeros' => ['07000001', '07000001'];
    }

    public function test_edit_error_workbook_keeps_editing_mode_on_reupload_until_sku_is_corrected(): void
    {
        Storage::fake('local');
        Queue::fake();
        [$category] = $this->catalog();
        $actor = $this->actor();
        $product = Product::factory()->create(['category_id' => $category->id]);
        $import = $this->storedImport($actor, $category, [$this->values('Исправленная плитка')], true);
        $this->app->call([new ProcessProductImport($import->id), 'handle']);
        $this->assertSame(1, $import->refresh()->failed_rows);

        $response = $this->actingAs($actor)->get('/api/v1/admin/product-imports/'.$import->id.'/errors')->assertOk();
        $errorPath = $response->baseResponse->getFile()->getPathname();
        try {
            $rows = app(ProductImportTemplateService::class)->read($category, $errorPath);
            $this->assertCount(1, $rows);
            $this->assertTrue($rows[0]['editing']);
            $this->assertArrayHasKey('sku', $rows[0]['values']);
            $this->assertSame('', $rows[0]['values']['sku']);
            $retryId = $this->postJson('/api/v1/admin/products/import', [
                'category_id' => $category->id,
                'file' => new UploadedFile($errorPath, 'errors.xlsx', null, null, true),
            ])->assertAccepted()->json('data.id');
            $this->app->call([new ProcessProductImport($retryId), 'handle']);
            $retry = ProductImport::query()->findOrFail($retryId);
            $this->assertSame('completed', $retry->status);
            $this->assertSame(1, $retry->failed_rows);
            $this->assertSame(0, $retry->created_rows);
            $this->assertSame(0, $retry->updated_rows);
            $this->assertSame(2, $retry->rowErrors()->sole()->row_number);
            $this->assertDatabaseCount('products', 1);

            $fixed = $rows[0]['values'];
            $fixed['sku'] = $product->sku;
            $corrected = $this->storedImport($actor, $category, [$fixed], $rows[0]['editing']);
            $this->app->call([new ProcessProductImport($corrected->id), 'handle']);
            $this->assertSame(1, $corrected->refresh()->updated_rows);
            $this->assertSame(0, $corrected->created_rows);
            $this->assertSame(0, $corrected->failed_rows);
            $this->assertSame('Исправленная плитка', $product->fresh()->name);
            $this->assertDatabaseCount('products', 1);
        } finally {
            unlink($errorPath);
        }
    }

    public function test_category_edit_workbook_changes_individual_packaging_and_multiselect_only_for_its_sku(): void
    {
        Storage::fake('local');
        [$category, $color, $features, $boolean] = $this->catalog();
        $area = Attribute::factory()->create(['slug' => 'package-area', 'name' => 'м² в упаковке', 'type' => 'decimal']);
        $category->attributes()->attach($area);
        $group = ProductGroup::factory()->create();
        $group->axes()->attach($color);
        $group->individualAttributes()->attach([$features->id, $area->id]);
        $products = Product::factory()->count(2)->create(['category_id' => $category->id, 'brand_id' => null]);
        foreach ($products as $index => $product) {
            $group->products()->attach($product);
            $product->attributeValues()->create(['attribute_id' => $color->id, 'value' => 'gray']);
            $product->attributeValues()->create(['attribute_id' => $features->id, 'value' => $index === 0 ? ['matte'] : ['stone']]);
            $product->attributeValues()->create(['attribute_id' => $boolean->id, 'value' => false]);
            $product->attributeValues()->create(['attribute_id' => $area->id, 'value' => $index === 0 ? 0.72 : 1.44]);
        }
        $import = $this->storedImport($this->actor(), $category, [[
            ...$this->values($products[0]->name), 'sku' => $products[0]->sku,
            'attribute.color' => 'Серый', 'attribute.features.1' => 'Матовая',
            'attribute.features.2' => 'Фактура; "камень"', 'attribute.rectified' => 'Да', 'attribute.package-area' => 2.16,
        ]], true);

        app(CategoryProductImportService::class)->process($import, Storage::disk('local')->path($import->path));

        $this->assertSame(1, $import->fresh()->updated_rows);
        $this->assertSame(0, $import->fresh()->failed_rows);
        $this->assertSame(2.16, $products[0]->fresh()->attributeValues->firstWhere('attribute_id', $area->id)->value);
        $this->assertSame(1.44, $products[1]->fresh()->attributeValues->firstWhere('attribute_id', $area->id)->value);
        $this->assertSame(['matte', 'stone'], $products[0]->fresh()->attributeValues->firstWhere('attribute_id', $features->id)->value);
        $this->assertSame(['stone'], $products[1]->fresh()->attributeValues->firstWhere('attribute_id', $features->id)->value);
        $this->assertTrue($products[1]->fresh()->attributeValues->firstWhere('attribute_id', $boolean->id)->value);
    }

    #[DataProvider('workbookCleanupCases')]
    public function test_readers_release_workbook_immediately_without_garbage_collection(string $reader, bool $invalid): void
    {
        [$category] = $this->catalog();
        $template = app(ProductImportTemplateService::class);
        $file = $template->create($category, [$this->values('Товар')]);
        if ($invalid) {
            $zip = new ZipArchive;
            $zip->open($file['path']);
            $sheet = $reader === 'metadata' ? 'xl/worksheets/sheet2.xml' : 'xl/worksheets/sheet1.xml';
            $xml = $zip->getFromName($sheet);
            $zip->addFromString($sheet, $reader === 'metadata'
                ? str_replace('AGAT_CATEGORY_TEMPLATE_V1', 'INVALID_MARKER', $xml)
                : str_replace('Название', 'Invalid header', $xml));
            $zip->close();
        }

        $garbageCollectionEnabled = gc_enabled();
        gc_disable();
        try {
            try {
                if ($reader === 'metadata') {
                    app(ProductImportTemplateCategoryValidator::class)->validate($category, $file['path']);
                } else {
                    $entries = $template->read($category, $file['path']);
                    $this->assertCount(1, $entries);
                    $this->assertSame('Товар', $entries[0]['values']['name']);
                }
                $this->assertFalse($invalid, 'Invalid workbooks must be rejected.');
            } catch (ValidationException $exception) {
                $this->assertTrue($invalid);
                $this->assertArrayHasKey('file', $exception->errors());
            }

            $this->assertTrue(unlink($file['path']), 'The reader must release its source workbook before returning or throwing.');
            $this->assertFileDoesNotExist($file['path']);
        } finally {
            if ($garbageCollectionEnabled) {
                gc_enable();
            }
        }
    }

    /** @return iterable<string, array{string, bool}> */
    public static function workbookCleanupCases(): iterable
    {
        yield 'preflight early return' => ['metadata', false];
        yield 'preflight validation error' => ['metadata', true];
        yield 'template success' => ['template', false];
        yield 'template header error' => ['template', true];
    }

    public function test_upload_rejects_wrong_category_before_queueing_and_names_both_categories(): void
    {
        Storage::fake('local');
        Queue::fake();
        [$category] = $this->catalog();
        $selected = Category::factory()->create(['name' => 'Мозаика']);
        $actor = $this->actor();
        foreach ([false, true] as $editing) {
            $file = app(ProductImportTemplateService::class)->create($category, [$this->values('Товар')], $editing);
            try {
                $response = $this->actingAs($actor)->postJson('/api/v1/admin/products/import', [
                    'category_id' => $selected->id,
                    'file' => new UploadedFile($file['path'], 'products-'.$selected->slug.'.xlsx', null, null, true),
                ])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['file']]]);
                $message = $response->json('error.details.file.0');
                $this->assertStringContainsString('«Плитка»', $message);
                $this->assertStringContainsString('«Мозаика»', $message);
            } finally {
                unlink($file['path']);
            }
        }
        $this->assertDatabaseCount('product_imports', 0);
        $this->assertDatabaseCount('import_dispatch_tasks', 0);
        $this->assertDatabaseCount('products', 0);
        $this->assertSame([], Storage::disk('local')->allFiles());
        Queue::assertNothingPushed();
    }

    public function test_upload_compares_category_ids_even_when_names_and_headers_are_identical(): void
    {
        Storage::fake('local');
        Queue::fake();
        $category = Category::factory()->create(['name' => 'Плитка']);
        $selected = Category::factory()->create(['name' => 'Плитка']);
        $file = app(ProductImportTemplateService::class)->create($category, [$this->values('Товар')]);
        try {
            $response = $this->actingAs($this->actor())->postJson('/api/v1/admin/products/import', [
                'category_id' => $selected->id,
                'file' => new UploadedFile($file['path'], 'renamed.xlsx', null, null, true),
            ])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['file']]]);
            $this->assertStringContainsString('ID '.$category->id, $response->json('error.details.file.0'));
            $this->assertStringContainsString('ID '.$selected->id, $response->json('error.details.file.0'));
        } finally {
            unlink($file['path']);
        }
        $this->assertDatabaseCount('product_imports', 0);
        Queue::assertNothingPushed();
    }

    public function test_upload_accepts_renamed_create_and_edit_templates_for_the_same_category_id(): void
    {
        Storage::fake('local');
        Queue::fake();
        $category = Category::factory()->create(['name' => 'Старое название']);
        $actor = $this->actor();
        foreach ([false, true] as $editing) {
            $file = app(ProductImportTemplateService::class)->create($category, [$this->values('Товар')], $editing);
            $category->update(['name' => 'Новое название']);
            try {
                $this->actingAs($actor)->postJson('/api/v1/admin/products/import', [
                    'category_id' => $category->id,
                    'file' => new UploadedFile($file['path'], 'мой-файл.xlsx', null, null, true),
                ])->assertAccepted()->assertJsonPath('data.category_id', $category->id)->assertJsonPath('data.status', 'pending');
            } finally {
                unlink($file['path']);
            }
        }
        $this->assertDatabaseCount('product_imports', 2);
        $this->assertDatabaseCount('products', 0);
        Queue::assertPushed(ProcessProductImport::class, 2);
    }

    public function test_upload_rejects_missing_or_invalid_category_metadata_before_queueing(): void
    {
        Storage::fake('local');
        Queue::fake();
        $category = Category::factory()->create();
        $actor = $this->actor();
        foreach (['missing', 'invalid-marker', 'fractional-id'] as $case) {
            $file = app(ProductImportTemplateService::class)->create($category, [$this->values('Товар')]);
            $zip = new ZipArchive;
            $zip->open($file['path']);
            if ($case === 'missing') {
                $zip->addFromString('xl/workbook.xml', str_replace('Справочники', 'Другой лист', $zip->getFromName('xl/workbook.xml')));
            } else {
                $source = $zip->getFromName('xl/worksheets/sheet2.xml');
                $source = $case === 'invalid-marker'
                    ? str_replace('AGAT_CATEGORY_TEMPLATE_V1', 'UNKNOWN_TEMPLATE', $source)
                    : str_replace('<v>'.$category->id.'</v>', '<v>'.$category->id.'.5</v>', $source);
                $zip->addFromString('xl/worksheets/sheet2.xml', $source);
            }
            $zip->close();
            try {
                $this->actingAs($actor)->postJson('/api/v1/admin/products/import', [
                    'category_id' => $category->id,
                    'file' => new UploadedFile($file['path'], 'products.xlsx', null, null, true),
                ])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['file']]]);
            } finally {
                unlink($file['path']);
            }
        }
        $this->assertDatabaseCount('product_imports', 0);
        $this->assertSame([], Storage::disk('local')->allFiles());
        Queue::assertNothingPushed();
    }

    public function test_worker_checks_category_before_product_headers_and_uses_current_category_name(): void
    {
        [$category] = $this->catalog();
        $selected = Category::factory()->create(['name' => 'Мозаика']);
        $file = app(ProductImportTemplateService::class)->create($category, [$this->values('Товар')]);
        $category->update(['name' => 'Керамическая плитка']);
        try {
            app(ProductImportTemplateService::class)->read($selected, $file['path']);
            $this->fail('The category must be checked before product headers.');
        } catch (ValidationException $exception) {
            $message = $exception->errors()['file'][0];
            $this->assertStringContainsString('«Керамическая плитка»', $message);
            $this->assertStringContainsString('«Мозаика»', $message);
        } finally {
            unlink($file['path']);
        }
    }

    public function test_import_errors_use_russian_column_labels_for_required_and_invalid_values(): void
    {
        Storage::fake('local');
        [$category, , , $boolean] = $this->catalog();
        $boolean->update(['name' => 'Ректификация']);
        $actor = $this->actor();
        $cases = [
            [['unit' => null], 'столбец «Единица продажи» должен быть заполнен.'],
            [['price' => null], 'столбец «Цена» должен быть заполнен.'],
            [['stock_quantity' => 'много'], 'столбец «Остаток» должен содержать целое число.'],
            [['price' => 'нет'], 'Поле «Цена» должно содержать число.'],
            [['old_price' => 10], 'Значение поля «Старая цена» должно быть не меньше 25.'],
            [['attribute.rectified' => 'не знаю'], 'столбец «Ректификация» должен содержать Да/Нет'],
        ];
        $rows = array_map(fn ($case, $index) => array_replace($this->values('Проверка '.$index), $case[0]), $cases, array_keys($cases));
        $import = $this->storedImport($actor, $category, $rows);
        app(CategoryProductImportService::class)->process($import, Storage::disk('local')->path($import->path));
        $errors = $import->rowErrors()->get();
        $this->assertCount(count($cases), $errors);
        foreach ($cases as $index => [, $message]) {
            $this->assertStringContainsString($message, $errors[$index]->messages[0]);
            $this->assertSame($index + 2, $errors[$index]->row_number);
        }
    }

    public function test_category_template_rejects_required_attributes_even_for_inactive_products(): void
    {
        Storage::fake('local');
        [$category, $color, $features] = $this->catalog();
        $category->attributes()->updateExistingPivot($color->id, ['is_required' => true]);
        $category->attributes()->updateExistingPivot($features->id, ['is_required' => true]);
        $import = $this->storedImport($this->actor(), $category, [$this->values('Черновик без характеристик')]);

        app(CategoryProductImportService::class)->process($import, Storage::disk('local')->path($import->path));

        $this->assertSame(0, $import->refresh()->created_rows);
        $this->assertSame(1, $import->failed_rows);
        $message = $import->rowErrors()->sole()->messages[0];
        $this->assertStringContainsString('обязательные характеристики не заполнены:', $message);
        $this->assertStringContainsString('«Цвет»', $message);
        $this->assertStringContainsString('«Свойства»', $message);
        $this->assertDatabaseMissing('products', ['name' => 'Черновик без характеристик']);
    }

    #[DataProvider('instructionWorkbooks')]
    public function test_instruction_requires_attributes_for_inactive_products_in_every_download(bool $editing, bool $errors): void
    {
        Storage::fake('local');
        Queue::fake();
        [$category, $color] = $this->catalog();
        $category->attributes()->updateExistingPivot($color->id, ['is_required' => true]);
        $actor = $this->actor();
        $product = Product::factory()->create(['category_id' => $category->id, 'is_active' => false]);
        $url = '/api/v1/admin/products/import-template?category_id='.$category->id.'&editing='.(int) $editing;
        if ($errors) {
            $values = $this->values('Неактивный товар без цвета') + ['is_active' => 'Нет'];
            if ($editing) {
                $values['sku'] = $product->sku;
            }
            $import = $this->storedImport($actor, $category, [$values], $editing);
            $this->app->call([new ProcessProductImport($import->id), 'handle']);
            $this->assertSame(1, $import->refresh()->failed_rows);
            $url = '/api/v1/admin/product-imports/'.$import->id.'/errors';
        }

        $response = $this->actingAs($actor)->get($url)->assertOk();
        $path = $response->baseResponse->getFile()->getPathname();
        $zip = new ZipArchive;
        try {
            $this->assertTrue($zip->open($path));
            $workbook = $this->xml($zip->getFromName('xl/workbook.xml'));
            $this->assertCount(1, $workbook->query('//*[local-name()="sheet" and @name="Инструкция" and @sheetId="3"]'));
            $sheet = $this->xml($zip->getFromName('xl/worksheets/sheet3.xml'));
            $text = $sheet->evaluate('string(//*[local-name()="row" and @r="3"])');
            $this->assertSame('Характеристики со звёздочкой обязательны для всех товаров, включая неактивные.', $text);
        } finally {
            $zip->close();
            unlink($path);
        }
    }

    /** @return iterable<string, array{bool, bool}> */
    public static function instructionWorkbooks(): iterable
    {
        yield 'creation template' => [false, false];
        yield 'editing template' => [true, false];
        yield 'creation errors' => [false, true];
        yield 'editing errors' => [true, true];
    }

    public function test_category_template_accepts_required_attributes_for_inactive_products(): void
    {
        Storage::fake('local');
        [$category, $color, $features] = $this->catalog();
        $category->attributes()->updateExistingPivot($color->id, ['is_required' => true]);
        $category->attributes()->updateExistingPivot($features->id, ['is_required' => true]);
        $import = $this->storedImport($this->actor(), $category, [
            $this->values('Неактивная плитка') + ['is_active' => 'Нет', 'attribute.color' => 'Белый', 'attribute.features.1' => 'Матовая'],
        ]);

        app(CategoryProductImportService::class)->process($import, Storage::disk('local')->path($import->path));

        $this->assertSame(1, $import->refresh()->created_rows);
        $this->assertSame(0, $import->failed_rows);
        $product = Product::query()->where('name', 'Неактивная плитка')->sole();
        $this->assertFalse($product->is_active);
        $this->assertSame('white', $product->attributeValues()->where('attribute_id', $color->id)->value('value'));
        $this->assertSame(['matte'], $product->attributeValues()->where('attribute_id', $features->id)->value('value'));
    }

    public function test_blank_and_populated_templates_preserve_excel_compatible_structure(): void
    {
        [$category] = $this->catalog();
        foreach ([[], [$this->values('Проверка Excel')]] as $rows) {
            $file = app(ProductImportTemplateService::class)->create($category, $rows);
            $zip = new ZipArchive;
            $zip->open($file['path']);
            try {
                $sheet = $this->xml($zip->getFromName('xl/worksheets/sheet1.xml'));
                $sheet->registerNamespace('s', 'http://schemas.openxmlformats.org/spreadsheetml/2006/main');
                $previousColumn = 0;
                foreach ($sheet->query('/s:worksheet/s:cols/s:col') as $column) {
                    $this->assertGreaterThan($previousColumn, (int) $column->getAttribute('min'), 'Column ranges must be ordered and must not overlap.');
                    $previousColumn = (int) $column->getAttribute('max');
                }
                $this->assertCount(1, $sheet->query('/s:worksheet/s:dataValidations/following-sibling::s:legacyDrawing'));
                $this->assertSame('Название *', $sheet->evaluate('string(/s:worksheet/s:sheetData/s:row[@r="1"]/s:c[@r="A1"]/s:is/s:t)'));
                $this->assertCount(count($rows) + 1, $sheet->query('/s:worksheet/s:sheetData/s:row'));
                if ($rows !== []) {
                    $this->assertSame('Проверка Excel', $sheet->evaluate('string(/s:worksheet/s:sheetData/s:row[@r="2"]/s:c[@r="A2"]/s:is/s:t)'));
                }
                $styles = $this->xml($zip->getFromName('xl/styles.xml'));
                $styles->registerNamespace('s', 'http://schemas.openxmlformats.org/spreadsheetml/2006/main');
                foreach ($styles->query('//*[@rgb]') as $color) {
                    $this->assertMatchesRegularExpression('/^[0-9A-F]{8}$/', $color->getAttribute('rgb'), 'SpreadsheetML colors must contain four ARGB bytes.');
                }
                $this->assertCount(1, $styles->query('/s:styleSheet/s:fonts/s:font[s:b]/s:b/following-sibling::s:sz'));
                foreach ($styles->query('/s:styleSheet/s:fonts/s:font') as $font) {
                    $this->assertCount(1, $styles->query('s:sz/following-sibling::s:color/following-sibling::s:name', $font));
                }
            } finally {
                $zip->close();
                unlink($file['path']);
            }
        }
    }

    public function test_category_template_has_hidden_ids_and_stop_dropdowns_for_all_5000_rows(): void
    {
        [$category, $color, $features, $boolean] = $this->catalog();
        $other = Attribute::factory()->create(['slug' => 'unrelated-attribute']);
        $response = $this->actingAs($this->actor())->get('/api/v1/admin/products/import-template?category_id='.$category->id)->assertOk();
        $path = $response->baseResponse->getFile()->getPathname();
        $zip = new ZipArchive;
        $zip->open($path);
        $workbook = $this->xml($zip->getFromName('xl/workbook.xml'));
        $this->assertSame('hidden', $workbook->query('//*[local-name()="sheet" and @name="Справочники"]')->item(0)->getAttribute('state'));
        $sheet = $this->xml($zip->getFromName('xl/worksheets/sheet1.xml'));
        $styles = $this->xml($zip->getFromName('xl/styles.xml'));
        foreach ([3, 4] as $column) {
            $columnStyle = $sheet->query('//*[local-name()="col" and @min="'.$column.'" and @max="'.$column.'"]')->item(0);
            $style = (int) $columnStyle->getAttribute('style');
            $format = $styles->query('//*[local-name()="cellXfs"]/*[local-name()="xf"]')->item($style);
            $this->assertSame('49', $format->getAttribute('numFmtId'));
        }
        $validations = $sheet->query('//*[local-name()="dataValidation"]');
        $this->assertCount(8, $validations);
        foreach ($validations as $validation) {
            $this->assertSame('stop', $validation->getAttribute('errorStyle'));
            $this->assertSame('1', $validation->getAttribute('showErrorMessage'));
            $this->assertMatchesRegularExpression('/^[A-Z]+2:[A-Z]+5001$/', $validation->getAttribute('sqref'));
            $name = $validation->textContent;
            $this->assertCount(1, $workbook->query('//*[local-name()="definedName" and @name="'.$name.'"]'));
        }
        $headers = app(ProductImportTemplateService::class)->headers($category);
        $this->assertArrayNotHasKey('sku', $headers);
        $this->assertArrayHasKey('slug', $headers);
        $this->assertArrayHasKey('attribute.color', $headers);
        $this->assertArrayHasKey('attribute.features.2', $headers);
        $this->assertArrayNotHasKey('attribute.'.$other->slug, $headers);
        $lookup = $zip->getFromName('xl/worksheets/sheet2.xml');
        $this->assertStringContainsString('Белый', $lookup);
        $this->assertStringContainsString('<v>'.$color->options->first()->id.'</v>', $lookup);
        $zip->close();
        unlink($path);
    }

    public function test_template_import_keeps_valid_rows_reports_named_errors_and_reimports_only_corrected_rows(): void
    {
        Storage::fake('local');
        Queue::fake();
        [$category, $color, $features, $boolean] = $this->catalog();
        $actor = $this->actor();
        Product::factory()->create(['category_id' => $category->id, 'name' => 'Уже существует', 'slug' => 'taken']);
        $valid = $this->values('Белая плитка') + ['attribute.color' => 'Белый', 'attribute.features.1' => 'Матовая', 'attribute.features.2' => 'Фактура; "камень"', 'attribute.rectified' => 'Нет'];
        $rows = [
            $valid,
            $this->values('Неверный цвет') + ['attribute.color' => 'Зелёный'],
            $this->values('Уже существует'),
            $this->values('Занятый slug') + ['slug' => 'taken'],
            $this->values('Белая плитка'),
            $this->values('Неверное число') + ['stock_quantity' => -5],
            $this->values('Неверное булево') + ['attribute.rectified' => 'Иногда'],
        ];
        $import = $this->storedImport($actor, $category, $rows);
        $this->app->call([new ProcessProductImport($import->id), 'handle']);
        $import->refresh();
        $this->assertSame('completed', $import->status);
        $this->assertSame(7, $import->total_rows);
        $this->assertSame(7, $import->processed_rows);
        $this->assertSame(1, $import->created_rows);
        $this->assertSame(6, $import->failed_rows);
        $this->assertDatabaseMissing('products', ['name' => 'Неверный цвет']);
        $created = Product::query()->where('name', 'Белая плитка')->sole();
        $this->assertSame('belaya-plitka', $created->slug);
        $this->assertMatchesRegularExpression('/^7\d{6}$/', $created->sku);
        $this->assertSame(['matte', 'stone'], $created->attributeValues()->where('attribute_id', $features->id)->value('value'));
        $this->assertFalse($created->attributeValues()->where('attribute_id', $boolean->id)->value('value'));
        $this->assertDatabaseCount('attribute_options', 4);
        $this->actingAs($actor)->getJson('/api/v1/admin/product-imports/'.$import->id)
            ->assertOk()->assertJsonPath('data.has_error_file', true)
            ->assertJsonPath('data.row_errors.0.name', 'Неверный цвет')
            ->assertJsonPath('data.row_errors.0.row', 3);
        $response = $this->get('/api/v1/admin/product-imports/'.$import->id.'/errors')->assertOk();
        $errorPath = $response->baseResponse->getFile()->getPathname();
        $errorRows = app(ProductImportTemplateService::class)->read($category, $errorPath);
        $this->assertCount(6, $errorRows);
        $this->assertSame('Неверный цвет', $errorRows[0]['values']['name']);
        $this->assertSame('Зелёный', $errorRows[0]['values']['attribute.color']);
        $fixed = $errorRows[0]['values'];
        $fixed['attribute.color'] = 'Серый';
        $retry = $this->storedImport($actor, $category, [$fixed]);
        $this->app->call([new ProcessProductImport($retry->id), 'handle']);
        $this->assertSame(1, $retry->refresh()->created_rows);
        $this->assertSame(0, $retry->failed_rows);
        $this->assertDatabaseCount('products', 3);
        $this->actingAs($this->actor())->get('/api/v1/admin/product-imports/'.$import->id.'/errors')->assertNotFound();
        unlink($errorPath);
    }

    public function test_category_edit_template_contains_sku_and_updates_only_matching_category_products(): void
    {
        Storage::fake('local');
        [$category, $color, $features, $boolean] = $this->catalog();
        $otherCategory = Category::factory()->create(['sku_prefix' => '8']);
        $product = Product::factory()->create(['category_id' => $category->id, 'name' => 'Исходная плитка', 'unit' => 'piece', 'price' => 25, 'is_active' => false]);
        ProductAttributeValue::query()->create(['product_id' => $product->id, 'attribute_id' => $color->id, 'value' => 'white']);
        ProductAttributeValue::query()->create(['product_id' => $product->id, 'attribute_id' => $features->id, 'value' => ['matte', 'stone']]);
        ProductAttributeValue::query()->create(['product_id' => $product->id, 'attribute_id' => $boolean->id, 'value' => true]);
        $template = app(ProductImportTemplateService::class);
        $rows = $template->editingRows($category);
        $this->assertSame($product->sku, $rows[0]['sku']);
        $this->assertSame('Белый', $rows[0]['attribute.color']);
        $this->assertSame('Матовая', $rows[0]['attribute.features.1']);
        $this->assertSame('Фактура; "камень"', $rows[0]['attribute.features.2']);
        $this->assertSame('Да', $rows[0]['attribute.rectified']);
        $this->assertArrayHasKey('sku', $template->headers($category, true));

        $updated = array_replace($rows[0], ['name' => 'Обновлённая плитка', 'slug' => null, 'price' => 99, 'attribute.color' => 'Серый', 'attribute.features.1' => 'Фактура; "камень"', 'attribute.features.2' => 'Фактура; "камень"']);
        $import = $this->storedImport($this->actor(), $category, [$updated], true);
        app(CategoryProductImportService::class)->process($import, Storage::disk('local')->path($import->path));

        $product->refresh();
        $this->assertSame($product->sku, $rows[0]['sku']);
        $this->assertSame($rows[0]['slug'], $product->slug);
        $this->assertSame('Обновлённая плитка', $product->name);
        $this->assertSame('99.00', $product->price);
        $this->assertSame('gray', $product->attributeValues()->where('attribute_id', $color->id)->value('value'));
        $this->assertSame(['stone'], $product->attributeValues()->where('attribute_id', $features->id)->value('value'));
        $this->assertSame(1, $import->refresh()->updated_rows);
        $this->assertSame(0, $import->created_rows);

        $wrongSku = array_replace($updated, ['sku' => Product::factory()->create(['category_id' => $otherCategory->id])->sku]);
        $invalidImport = $this->storedImport($this->actor(), $category, [$wrongSku], true);
        app(CategoryProductImportService::class)->process($invalidImport, Storage::disk('local')->path($invalidImport->path));
        $this->assertSame(1, $invalidImport->refresh()->failed_rows);
        $this->assertStringContainsString('выбранной категории', $invalidImport->rowErrors()->sole()->messages[0]);
    }

    public function test_duplicate_name_found_after_create_rolls_back_the_row_and_keeps_its_checkpoint(): void
    {
        Storage::fake('local');
        [$category, $color] = $this->catalog();
        $existing = Product::factory()->create(['name' => 'Existing product']);
        $import = $this->storedImport($this->actor(), $category, [
            $this->values('Conflicting tile') + ['attribute.color' => 'Белый'],
            $this->values('Valid tile') + ['attribute.color' => 'Серый'],
        ]);
        $allocatedSku = null;
        // Make a case-insensitive name conflict visible only after the first row allocates its SKU.
        Product::created(function (Product $product) use ($existing, &$allocatedSku): void {
            if ($product->name === 'Conflicting tile') {
                $allocatedSku = $product->sku;
                Product::query()->whereKey($existing->id)->update(['name' => 'CONFLICTING TILE']);
            }
        });

        $service = app(CategoryProductImportService::class);
        $path = Storage::disk('local')->path($import->path);
        $this->assertTrue($service->process($import, $path));
        $this->assertTrue($service->process($import->fresh(), $path));

        $import->refresh();
        $this->assertSame(2, $import->processed_rows);
        $this->assertSame(1, $import->created_rows);
        $this->assertSame(1, $import->failed_rows);
        $this->assertSame(3, $import->last_processed_row);
        $this->assertSame(['Строка 2: товар с таким наименованием уже существует.'], $import->rowErrors()->sole()->messages);
        $this->assertDatabaseMissing('products', ['name' => 'Conflicting tile']);
        $this->assertSame('Existing product', $existing->fresh()->name);
        $saved = Product::query()->where('name', 'Valid tile')->sole();
        $this->assertSame($allocatedSku, $saved->sku);
        $this->assertSame('gray', $saved->attributeValues()->where('attribute_id', $color->id)->sole()->value);
        $this->assertDatabaseCount('product_attribute_values', 1);
        $this->assertSame('Valid tile', AuditLog::query()->where('action', 'product.created')->sole()->entity_snapshot['name']);
    }

    public function test_checkpoint_resumes_after_interruption_and_chunks_large_workbooks_without_duplicates(): void
    {
        Storage::fake('local');
        Queue::fake();
        $category = Category::factory()->create(['sku_prefix' => '8']);
        $actor = $this->actor();
        $rows = array_map(fn ($index) => $this->values('Товар '.$index), range(1, 101));
        $import = $this->storedImport($actor, $category, $rows);
        $service = app(CategoryProductImportService::class);
        $this->assertFalse($service->process($import, Storage::disk('local')->path($import->path)));
        $this->assertSame(100, $import->refresh()->created_rows);
        $this->assertSame(101, $import->last_processed_row);
        // A new service run sees exactly the persisted checkpoint, as after a worker interruption.
        $this->assertTrue($service->process($import->fresh('user'), Storage::disk('local')->path($import->path)));
        $this->assertSame(101, $import->refresh()->created_rows);
        $this->assertSame(0, $import->failed_rows);
        $this->assertDatabaseCount('products', 101);
        $this->app->call([new ProcessProductImport($import->id), 'handle']);
        $this->assertSame('completed', $import->refresh()->status);
        $this->assertDatabaseCount('products', 101);
    }

    public function test_template_rejects_wrong_category_invalid_shape_and_more_than_5000_rows_before_any_writes(): void
    {
        Storage::fake('local');
        $category = Category::factory()->create();
        $other = Category::factory()->create();
        $template = app(ProductImportTemplateService::class);
        $file = $template->create($category, [$this->values('Test')]);
        try {
            $template->read($other, $file['path']);
            $this->fail('The category metadata must match.');
        } catch (ValidationException $exception) {
            $this->assertStringContainsString('выбранной категории', $exception->getMessage());
        } finally {
            unlink($file['path']);
        }
        $rows = array_fill(0, 5001, $this->values('Too many'));
        $file = $template->create($category, $rows);
        try {
            $template->read($category, $file['path']);
            $this->fail('The row limit must apply before writes.');
        } catch (ValidationException $exception) {
            $this->assertStringContainsString('5000', $exception->getMessage());
        } finally {
            unlink($file['path']);
        }
        $this->assertDatabaseCount('products', 0);
    }

    public function test_template_and_failed_rows_download_require_import_permission(): void
    {
        $category = Category::factory()->create();
        $this->getJson('/api/v1/admin/products/import-template?category_id='.$category->id)->assertUnauthorized();
        $this->actingAs($this->actor('catalog.manage'))->getJson('/api/v1/admin/products/import-template?category_id='.$category->id)->assertForbidden();
        $this->actingAs($this->actor())->getJson('/api/v1/admin/products/import-template?category_id=999999')->assertUnprocessable();
    }

    public function test_sparse_rows_keep_physical_excel_row_numbers_and_enforce_the_last_template_row(): void
    {
        Storage::fake('local');
        $category = Category::factory()->create(['sku_prefix' => '8']);
        $import = $this->storedImport($this->actor(), $category, [[], [], [], ['name' => 'Ошибка на строке 5']]);
        app(CategoryProductImportService::class)->process($import, Storage::disk('local')->path($import->path));
        $this->assertSame(1, $import->refresh()->total_rows);
        $this->assertSame(5, $import->rowErrors()->sole()->row_number);

        $rows = array_fill(0, 5000, []);
        $rows[] = $this->values('Товар на строке 5002');
        $file = app(ProductImportTemplateService::class)->create($category, $rows);
        try {
            app(ProductImportTemplateService::class)->read($category, $file['path']);
            $this->fail('A sparse row after row 5001 must be rejected.');
        } catch (ValidationException $exception) {
            $this->assertStringContainsString('5001', $exception->getMessage());
        } finally {
            unlink($file['path']);
        }
    }

    public function test_stock_range_limits_are_saved_and_overflow_fails_only_that_row(): void
    {
        Storage::fake('local');
        $category = Category::factory()->create(['sku_prefix' => '8']);
        $import = $this->storedImport($this->actor(), $category, [
            $this->values('Нулевой остаток') + ['stock_quantity' => 0],
            $this->values('Слишком большой остаток') + ['stock_quantity' => 2_147_483_648],
            $this->values('Максимальный остаток') + ['stock_quantity' => 2_147_483_647],
        ]);
        app(CategoryProductImportService::class)->process($import, Storage::disk('local')->path($import->path));
        $this->assertSame(2, $import->refresh()->created_rows);
        $this->assertSame(1, $import->failed_rows);
        $error = $import->rowErrors()->sole();
        $this->assertSame(3, $error->row_number);
        $this->assertStringContainsString('«Остаток»', $error->messages[0]);
        $this->assertStringContainsString('2147483647', $error->messages[0]);
        $this->assertDatabaseHas('products', ['name' => 'Нулевой остаток', 'stock_quantity' => 0]);
        $this->assertDatabaseHas('products', ['name' => 'Максимальный остаток', 'stock_quantity' => 2_147_483_647]);
    }

    private function catalog(): array
    {
        $category = Category::factory()->create(['name' => 'Плитка', 'sku_prefix' => '7']);
        $color = Attribute::factory()->create(['slug' => 'color', 'name' => 'Цвет', 'type' => 'select', 'unit' => null]);
        $color->options()->createMany([['label' => 'Белый', 'value' => 'white'], ['label' => 'Серый', 'value' => 'gray']]);
        $features = Attribute::factory()->create(['slug' => 'features', 'name' => 'Свойства', 'type' => 'multiselect', 'unit' => null]);
        $features->options()->createMany([['label' => 'Матовая', 'value' => 'matte'], ['label' => 'Фактура; "камень"', 'value' => 'stone']]);
        $boolean = Attribute::factory()->create(['slug' => 'rectified', 'type' => 'boolean', 'unit' => null]);
        $category->attributes()->attach([$color->id, $features->id, $boolean->id]);

        return [$category, $color, $features, $boolean];
    }

    private function values(string $name): array
    {
        return ['name' => $name, 'unit' => 'Штука', 'price' => 25];
    }

    private function storedImport(User $actor, Category $category, array $rows, bool $editing = false): ProductImport
    {
        $file = app(ProductImportTemplateService::class)->create($category, $rows, $editing);
        $path = 'product-imports/'.basename($file['path']).'.xlsx';
        Storage::disk('local')->put($path, file_get_contents($file['path']));
        unlink($file['path']);

        return ProductImport::query()->create([
            'user_id' => $actor->id, 'category_id' => $category->id, 'original_filename' => 'products.xlsx',
            'disk' => 'local', 'path' => $path, 'status' => 'pending',
        ]);
    }

    private function actor(string $permission = 'imports.manage'): User
    {
        $this->seed([RoleSeeder::class, PermissionSeeder::class]);
        $role = Role::factory()->create();
        $role->permissions()->attach(Permission::query()->where('code', $permission)->sole());
        $user = User::factory()->create();
        $user->roles()->attach($role);

        return $user;
    }

    private function xml(string $xml): DOMXPath
    {
        $document = new DOMDocument;
        $document->loadXML($xml);

        return new DOMXPath($document);
    }
}
