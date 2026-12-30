<?php

namespace Tests\Integration;

use App\Jobs\ProcessProductImport;
use App\Models\AuditLog;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductImport;
use App\Models\Role;
use App\Models\User;
use App\Services\ProductExportService;
use App\Services\ProductImportTemplateService;
use App\Support\ProductWorkbookSchema;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use OpenSpout\Common\Entity\Row;
use OpenSpout\Reader\XLSX\Reader;
use OpenSpout\Writer\XLSX\Writer;

abstract class ProductImportQueueTestCase extends RedisQueueTestCase
{
    protected User $actor;

    #[\Override]
    protected function setUp(): void
    {
        parent::setUp();
        // Workers need committed fixtures, so tests cannot use a wrapping transaction.
        // Reset the isolated schema forward; data migrations may intentionally reject down().
        $this->artisan('migrate:fresh', ['--force' => true])->assertExitCode(0);
        $this->seed([RoleSeeder::class, PermissionSeeder::class]);
        $this->actor = $this->manager();
    }

    protected function manager(): User
    {
        $user = User::factory()->create();
        $user->roles()->attach(Role::query()->where('slug', 'catalog-manager')->sole());

        return $user;
    }

    /**
     * @param  list<array<string, mixed>|null>  $rows  Null writes an empty generic workbook row.
     * @param  list<string>  $extraHeaders
     */
    protected function upload(Category $category, array $rows, bool $template = false, bool $editing = false, array $extraHeaders = []): ProductImport
    {
        $path = $template
            ? app(ProductImportTemplateService::class)->create($category, $rows, $editing)['path']
            : $this->genericWorkbook($category, $rows, $extraHeaders);
        try {
            $response = $this->actingAs($this->actor)->post('/api/v1/admin/products/import', [
                'file' => new UploadedFile($path, 'queue-products.xlsx', ProductExportService::CONTENT_TYPE, null, true),
                ...($template ? ['category_id' => $category->id] : []),
            ])->assertAccepted()->assertJsonPath('data.status', 'pending');
        } finally {
            unlink($path);
        }

        $import = ProductImport::query()->findOrFail($response->json('data.id'));
        $this->createdFiles[] = $import->path;
        Storage::disk('local')->assertExists($import->path);
        $this->assertSame($template ? $category->id : null, $import->category_id);
        $this->assertSame(1, $this->queueSize());
        $this->assertIdentifierOnlyPayload(
            $this->soleReadyPayload(), ProcessProductImport::class, 'productImportId', $import->id,
            [$import->path, $import->original_filename, $this->actor->email],
        );
        $this->importStatus($import)->assertJsonPath('data.status', 'pending');

        return $import;
    }

    /**
     * @param  list<array<string, mixed>|null>  $rows
     * @param  list<string>  $extraHeaders
     */
    private function genericWorkbook(Category $category, array $rows, array $extraHeaders): string
    {
        $path = tempnam(storage_path('framework/testing'), 'queue-products-');
        $headers = array_values(array_unique([
            ...array_diff(ProductWorkbookSchema::BASE_HEADERS, ['collection_name']), ...$extraHeaders,
        ]));
        $writer = new Writer;
        $writer->openToFile($path);
        try {
            $writer->addRow(Row::fromValues($headers));
            foreach ($rows as $row) {
                if ($row === null) {
                    $writer->addRow(Row::fromValues([]));

                    continue;
                }
                $values = $row + [
                    'category_id' => $category->id, 'unit' => 'piece', 'price' => 25,
                    'stock_quantity' => 1, 'is_active' => false, 'is_on_sale' => false,
                ];
                $writer->addRow(Row::fromValues(array_map(
                    static fn (string $header): mixed => $values[$header] ?? null, $headers,
                )));
            }
        } finally {
            $writer->close();
        }

        return $path;
    }

    protected function importStatus(ProductImport $import): TestResponse
    {
        return $this->actingAs($this->actor)->getJson('/api/v1/admin/product-imports/'.$import->id)->assertOk();
    }

    protected function assertCompleted(ProductImport $import, int $created, int $updated = 0, int $failed = 0, ?int $total = null): void
    {
        $total ??= $created + $updated + $failed;
        $this->importStatus($import)
            ->assertJsonPath('data.status', 'completed')
            ->assertJsonPath('data.total_rows', $total)
            ->assertJsonPath('data.processed_rows', $total)
            ->assertJsonPath('data.created_rows', $created)
            ->assertJsonPath('data.updated_rows', $updated)
            ->assertJsonPath('data.failed_rows', $failed)
            ->assertJsonPath('data.has_error_file', $failed > 0);
        $this->assertSame(0, $this->queueSize());
        $this->assertDatabaseCount('failed_jobs', 0);
        $this->assertDatabaseHas('import_dispatch_tasks', [
            'import_type' => 'product', 'import_id' => $import->id, 'status' => 'completed',
        ]);
        Storage::disk('local')->assertMissing($import->path);
        $this->assertDatabaseHas('storage_cleanup_tasks', [
            'disk' => 'local', 'path' => $import->path, 'status' => 'completed',
        ]);
        $this->assertSame(1, AuditLog::query()->where('entity_type', ProductImport::class)
            ->where('entity_id', $import->id)->where('action', 'import.submitted')->count());
        $terminal = AuditLog::query()->where('entity_type', ProductImport::class)
            ->where('entity_id', $import->id)->where('action', 'import.completed')->sole();
        $this->assertSame($this->actor->id, $terminal->actor_id);
        $this->assertSame($created, $terminal->metadata['created']);
        $this->assertSame($updated, $terminal->metadata['updated']);
        $this->assertSame($failed, $terminal->metadata['failed']);
        $this->assertSame($total, $terminal->metadata['processed']);
    }

    /** @param list<string> $names
     * @param  list<int>  $rowNumbers
     */
    protected function assertPrivateErrorReport(ProductImport $import, array $names, array $rowNumbers = []): void
    {
        $other = $this->manager();
        $this->actingAs($other)->getJson('/api/v1/admin/product-imports/'.$import->id)->assertNotFound();
        $this->get('/api/v1/admin/product-imports/'.$import->id.'/errors')->assertNotFound();
        $response = $this->actingAs($this->actor)->get('/api/v1/admin/product-imports/'.$import->id.'/errors')
            ->assertOk()->assertHeader('content-type', ProductExportService::CONTENT_TYPE);
        $path = $response->baseResponse->getFile()->getPathname();
        $reader = new Reader;
        try {
            $reader->open($path);
            $cells = [];
            $reportedRows = [];
            foreach ($reader->getSheetIterator() as $sheet) {
                foreach ($sheet->getRowIterator() as $index => $row) {
                    $cells = [...$cells, ...$row->toArray()];
                    if ($index > 1) {
                        $reportedRows[] = $row->toArray()[0];
                    }
                }
            }
            if ($rowNumbers !== []) {
                $this->assertSame($rowNumbers, $reportedRows);
            }
            foreach ($names as $name) {
                $this->assertContains($name, $cells);
            }
        } finally {
            $reader->close();
            unlink($path);
        }
    }

    protected function productAudits(ProductImport $import): Builder
    {
        return AuditLog::query()->where('entity_type', Product::class)->where('metadata->import_id', $import->id);
    }

    protected function skuCounter(): int
    {
        return DB::table('catalog_counters')->where('name', 'product_sku_number')->value('next_value');
    }

    protected function assertDuplicateDeliveryIsHarmless(ProductImport $import): void
    {
        $before = $import->refresh()->getRawOriginal();
        $audits = AuditLog::query()->count();
        $products = Product::query()->orderBy('id')->get()->toArray();
        $errors = $import->rowErrors()->orderBy('id')->get()->toArray();
        $items = $import->items()->orderBy('id')->get()->toArray();
        $sku = $this->skuCounter();
        ProcessProductImport::dispatch($import->id);
        $this->runWorker();
        $this->assertSame($before, $import->refresh()->getRawOriginal());
        $this->assertSame($audits, AuditLog::query()->count());
        $this->assertSame($products, Product::query()->orderBy('id')->get()->toArray());
        $this->assertSame($errors, $import->rowErrors()->orderBy('id')->get()->toArray());
        $this->assertSame($items, $import->items()->orderBy('id')->get()->toArray());
        $this->assertSame($sku, $this->skuCounter());
        $this->assertSame(0, $this->queueSize());
    }
}
