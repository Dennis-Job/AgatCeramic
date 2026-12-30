<?php

namespace Tests\Feature\Api;

use App\Jobs\ProcessProductImport;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductImport;
use App\Models\ProductImportItem;
use App\Models\Role;
use App\Models\User;
use App\Services\GenericProductImportService;
use App\Services\ProductExportService;
use App\Services\ProductImportService;
use App\Support\ProductWorkbookSchema;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use OpenSpout\Common\Entity\Row;
use OpenSpout\Reader\XLSX\Reader;
use OpenSpout\Writer\XLSX\Writer;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\TestCase;

class GenericProductImportRowNumbersTest extends TestCase
{
    use RefreshDatabase;

    private User $actor;

    #[\Override]
    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        Queue::fake();
        $this->seed([RoleSeeder::class, PermissionSeeder::class]);
        $this->actor = User::factory()->create();
        $this->actor->roles()->attach(Role::query()->where('slug', 'catalog-manager')->sole());
    }

    #[DataProvider('layouts')]
    public function test_preflight_sync_error_and_downloaded_report_use_physical_rows(bool $localized): void
    {
        $path = $this->workbook($localized, invalid: true);
        $service = app(ProductImportService::class);
        try {
            $inspection = $service->inspect($path);
            $this->assertSame(2, $inspection['total']);
            $this->assertSame([6], array_column($inspection['errors'], 'row'));
            $plan = $service->prepareForQueue($path);
            $this->assertSame([3], array_column($plan['items'], 'row'));
            $this->assertSame([6], array_column($plan['errors'], 'row'));
            try {
                $service->import($this->actor, $path);
                $this->fail('Invalid price must reject the entire synchronous import.');
            } catch (ValidationException $exception) {
                $this->assertStringContainsString('Строка 6:', collect($exception->errors())->flatten()->first());
            }
            $import = $this->upload($path);
        } finally {
            unlink($path);
        }

        $this->app->call([new ProcessProductImport($import->id), 'handle']);

        $this->assertSame('completed', $import->refresh()->status);
        $this->assertSame(2, $import->total_rows);
        $this->assertSame(2, $import->processed_rows);
        $this->assertSame(1, $import->failed_rows);
        $this->assertSame(0, $import->updated_rows);
        $this->assertSame(0, $import->items()->count());
        $this->assertDatabaseMissing('products', ['name' => 'Imported sparse tile 1']);
        $this->assertDatabaseMissing('products', ['name' => 'Imported sparse tile 2']);
        $this->assertPhysicalErrorReport($import);
    }

    #[DataProvider('layouts')]
    public function test_saved_plan_retry_and_late_error_keep_physical_rows(bool $localized): void
    {
        $path = $this->workbook($localized);
        try {
            $import = $this->upload($path);
            $this->assertFalse(app(GenericProductImportService::class)->initialize($import, $path));
        } finally {
            unlink($path);
        }
        $this->assertSame([3, 6], $import->items()->orderBy('row_number')->pluck('row_number')->all());
        $this->assertSame(2, $import->refresh()->total_rows);
        $failure = new RuntimeException('Synthetic checkpoint failure.');
        ProductImportItem::updating(static function (ProductImportItem $item) use ($failure): void {
            if ($item->row_number === 6 && $item->status === 'completed' && $item->productImport()->firstOrFail()->attempts === 1) {
                throw $failure;
            }
        });
        try {
            $this->app->call([new ProcessProductImport($import->id), 'handle']);
            $this->fail('The second row checkpoint must fail.');
        } catch (RuntimeException $exception) {
            $this->assertSame($failure, $exception);
        }
        $this->assertSame(3, $import->refresh()->last_processed_row);
        $this->assertSame(1, $import->processed_rows);
        $this->assertSame(['completed', 'pending'], $import->items()->orderBy('row_number')->pluck('status')->all());
        $this->assertDatabaseMissing('products', ['name' => 'Imported sparse tile 2']);
        $this->assertSame(1, DB::table('audit_logs')->where('action', 'product.updated')->count());

        // A conflict introduced after planning must report the original row on retry.
        Product::factory()->create(['barcode' => '4600000000002']);
        $this->app->call([new ProcessProductImport($import->id), 'handle']);
        $this->assertSame('completed', $import->refresh()->status);
        $this->assertSame(6, $import->last_processed_row);
        $this->assertSame(2, $import->processed_rows);
        $this->assertSame(1, $import->updated_rows);
        $this->assertSame(1, $import->failed_rows);
        $this->assertSame(['completed', 'failed'], $import->items()->orderBy('row_number')->pluck('status')->all());
        $this->assertSame(1, DB::table('audit_logs')->where('action', 'product.updated')->count());
        $this->assertPhysicalErrorReport($import);
        $before = $import->getRawOriginal();
        $this->app->call([new ProcessProductImport($import->id), 'handle']);
        $this->assertSame($before, $import->refresh()->getRawOriginal());
        $this->assertSame(1, $import->rowErrors()->count());
    }

    public static function layouts(): iterable
    {
        yield 'technical' => [false];
        yield 'localized' => [true];
    }

    private function workbook(bool $localized, bool $invalid = false): string
    {
        $category = Category::factory()->create();
        $products = Product::factory()->count(2)->create(['category_id' => $category->id, 'brand_id' => null, 'is_active' => false]);
        $columns = $localized ? array_keys(ProductWorkbookSchema::MANAGER_HEADERS) : [...ProductWorkbookSchema::REQUIRED_IMPORT_HEADERS, 'barcode'];
        $headers = $localized ? array_values(ProductWorkbookSchema::MANAGER_HEADERS) : $columns;
        $path = tempnam(storage_path('framework/testing'), 'sparse-products-');
        $writer = new Writer;
        $writer->openToFile($path);
        try {
            $writer->addRow(Row::fromValues($headers));
            $writer->addRow(Row::fromValues([]));
            foreach ($products as $index => $product) {
                if ($index === 1) {
                    $writer->addRow(Row::fromValues([]));
                    $writer->addRow(Row::fromValues([' ', null]));
                }
                $values = [
                    'sku' => $product->sku, 'name' => 'Imported sparse tile '.($index + 1),
                    'barcode' => '460000000000'.($index + 1),
                    'slug' => $product->slug, 'category_id' => $category->id, 'category_name' => $category->name,
                    'price' => $invalid && $index === 1 ? -1 : 25, 'unit' => $localized ? 'Штука' : 'piece',
                    'stock_quantity' => 1, 'is_active' => $localized ? 'Нет' : false, 'is_on_sale' => $localized ? 'Нет' : false,
                ];
                $writer->addRow(Row::fromValues(array_map(static fn (string $column): mixed => $values[$column] ?? null, $columns)));
            }
        } finally {
            $writer->close();
        }

        return $path;
    }

    private function upload(string $path): ProductImport
    {
        $response = $this->actingAs($this->actor)->post('/api/v1/admin/products/import', [
            'file' => new UploadedFile($path, 'sparse-products.xlsx', ProductExportService::CONTENT_TYPE, null, true),
        ])->assertAccepted();

        return ProductImport::query()->findOrFail($response->json('data.id'));
    }

    private function assertPhysicalErrorReport(ProductImport $import): void
    {
        $this->assertSame(6, $import->rowErrors()->sole()->row_number);
        $this->getJson('/api/v1/admin/product-imports/'.$import->id)->assertOk()->assertJsonPath('data.row_errors.0.row', 6);
        $response = $this->get('/api/v1/admin/product-imports/'.$import->id.'/errors')->assertOk();
        $path = $response->baseResponse->getFile()->getPathname();
        $reader = new Reader;
        try {
            $reader->open($path);
            $rows = [];
            foreach ($reader->getSheetIterator() as $sheet) {
                foreach ($sheet->getRowIterator() as $row) {
                    $rows[] = $row->toArray();
                }
            }
            $this->assertSame('Строка Excel', $rows[0][0]);
            $this->assertSame(6, $rows[1][0]);
            $this->assertSame('Imported sparse tile 2', $rows[1][1]);
            $this->assertCount(2, $rows);
        } finally {
            $reader->close();
            unlink($path);
        }
    }
}
