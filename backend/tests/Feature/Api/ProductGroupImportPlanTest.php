<?php

namespace Tests\Feature\Api;

use App\Jobs\ProcessProductImport;
use App\Models\Attribute;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductGroup;
use App\Models\ProductImport;
use App\Models\ProductImportItem;
use App\Models\Role;
use App\Models\User;
use App\Services\ProductGroupImportService;
use App\Services\ProductGroupManagementService;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use OpenSpout\Reader\XLSX\Reader;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\TestCase;

class ProductGroupImportPlanTest extends TestCase
{
    use RefreshDatabase;

    #[DataProvider('malformedPayloads')]
    public function test_process_rejects_the_entire_malformed_plan_without_writes(mixed $payload): void
    {
        [$group, $change] = $this->groupChange();
        // A valid deletion before the broken change must never be applied.
        if (is_array($payload) && isset($payload['changes']) && is_array($payload['changes']) && array_is_list($payload['changes']) && $payload['changes'] !== []) {
            array_unshift($payload['changes'], ['action' => 'disband', 'group_id' => $group->id]);
        }
        [$import, $item] = $this->persistedPlan($payload);
        $service = app(ProductGroupImportService::class);

        $this->assertTrue($service->process($import));
        $this->assertTrue($service->process($import->fresh()));

        $this->assertSame('failed', $item->fresh()->status);
        $this->assertSame(1, $import->fresh()->failed_rows);
        $this->assertSame(2, $import->fresh()->processed_rows);
        $this->assertSame(0, $import->fresh()->created_rows);
        $this->assertSame(0, $import->fresh()->updated_rows);
        $this->assertSame(1, $import->rowErrors()->count());
        $this->assertStringContainsString('Сохранённый план импорта групп повреждён', implode(' ', $import->rowErrors()->sole()->messages));
        $this->assertSame('Original', $group->fresh()->name);
        $this->assertEqualsCanonicalizing($change['product_ids'], $group->products()->pluck('products.id')->all());
        $this->assertSame($change['axis_attribute_ids'], $group->axes()->pluck('attributes.id')->all());
        $this->assertDatabaseCount('product_groups', 1);
        $this->assertDatabaseCount('audit_logs', 0);
    }

    public static function malformedPayloads(): iterable
    {
        yield 'null payload' => [null];
        yield 'scalar payload' => ['broken'];
        yield 'missing changes' => [[]];
        yield 'null changes' => [['changes' => null]];
        yield 'scalar changes' => [['changes' => 'broken']];
        yield 'empty changes' => [['changes' => []]];
        yield 'map changes' => [['changes' => ['broken' => ['action' => 'disband', 'group_id' => 1]]]];
        yield 'scalar change' => [['changes' => ['broken']]];
        yield 'missing action' => [['changes' => [[]]]];
        yield 'unknown action' => [['changes' => [['action' => 'future-action']]]];
        yield 'non-string action' => [['changes' => [['action' => 1]]]];
        foreach ([null, '1', 1.5, 0, -1, true] as $index => $id) {
            yield 'invalid disband ID '.$index => [['changes' => [['action' => 'disband', 'group_id' => $id]]]];
        }
        $create = ['action' => 'create', 'group_id' => null, 'code' => 'NEW', 'name' => 'New',
            'axis_attribute_ids' => [1], 'product_ids' => [1, 2]];
        yield 'unknown action with otherwise valid fields' => [['changes' => [array_replace($create, ['action' => 'future-action', 'group_id' => 1])]]];
        yield 'non-string action with otherwise valid fields' => [['changes' => [array_replace($create, ['action' => 1, 'group_id' => 1])]]];
        foreach (['code', 'name', 'group_id', 'axis_attribute_ids', 'product_ids'] as $key) {
            $missing = $create;
            unset($missing[$key]);
            yield 'missing '.$key => [['changes' => [$missing]]];
        }
        foreach (['axis_attribute_ids', 'product_ids', 'individual_attribute_ids'] as $key) {
            foreach ([null, '1', ['id' => 1], ['1'], [1.5], [true], [0], [-1]] as $index => $ids) {
                yield $key.' invalid '.$index => [['changes' => [array_replace($create, [$key => $ids])]]];
            }
        }
        yield 'non-string code' => [['changes' => [array_replace($create, ['code' => 12])]]];
        yield 'non-string name' => [['changes' => [array_replace($create, ['name' => null])]]];
        yield 'create with existing ID' => [['changes' => [array_replace($create, ['group_id' => 1])]]];
        yield 'update without ID' => [['changes' => [array_replace($create, ['action' => 'update'])]]];
    }

    public function test_valid_saved_plan_preserves_legacy_optional_roles_and_is_applied_once(): void
    {
        [$group, $change] = $this->groupChange();
        $individual = Attribute::factory()->create(['type' => 'text']);
        $group->products()->first()->category->attributes()->attach($individual);
        $group->individualAttributes()->attach($individual);
        [$import, $item] = $this->persistedPlan(['changes' => [$change]]);
        $service = app(ProductGroupImportService::class);

        $service->process($import);
        $service->process($import->fresh());

        $this->assertSame('completed', $item->fresh()->status);
        $this->assertSame('Changed', $group->fresh()->name);
        $this->assertSame([$individual->id], $group->individualAttributes()->pluck('attributes.id')->all());
        $this->assertSame(1, $import->fresh()->updated_rows);
        $this->assertSame(0, $import->fresh()->failed_rows);
        $this->assertDatabaseCount('audit_logs', 1);
    }

    public function test_job_finishes_corrupt_plan_with_visible_errors_and_fresh_plan_can_recover(): void
    {
        Storage::fake('local');
        $this->seed([RoleSeeder::class, PermissionSeeder::class]);
        [$group, $change] = $this->groupChange();
        [$import, $item] = $this->persistedPlan(['changes' => [$change, ['action' => 'unknown']]]);
        $import->user->roles()->attach(Role::query()->where('slug', 'super-admin')->sole());
        Storage::disk('local')->put($import->path, 'Already initialized workbook');
        $job = new ProcessProductImport($import->id);
        $this->app->call([$job, 'handle']);
        $this->app->call([$job, 'handle']);

        // Existing lifecycle uses completed + failed_rows for a handled plan error.
        $this->assertSame('completed', $import->fresh()->status);
        $this->assertSame('failed', $item->fresh()->status);
        $this->assertSame(1, $import->fresh()->failed_rows);
        $this->assertSame(2, $import->fresh()->processed_rows);
        $this->assertSame(0, $import->fresh()->updated_rows);
        $this->assertSame('Original', $group->fresh()->name);
        $this->assertDatabaseCount('audit_logs', 1);
        $report = app(ProductGroupImportService::class)->createErrorReport($import->fresh());
        $this->assertReportContainsPlanError($report['path']);

        [$retry] = $this->persistedPlan(['changes' => [$change]]);
        $retry->user->roles()->attach(Role::query()->where('slug', 'super-admin')->sole());
        Storage::disk('local')->put($retry->path, 'Reinitialized workbook');
        $retryJob = new ProcessProductImport($retry->id);
        $this->app->call([$retryJob, 'handle']);
        $this->app->call([$retryJob, 'handle']);
        $this->assertSame('completed', $retry->fresh()->status);
        $this->assertSame(0, $retry->fresh()->failed_rows);
        $this->assertSame(1, $retry->fresh()->updated_rows);
        $this->assertSame('Changed', $group->fresh()->name);
        $this->assertDatabaseCount('audit_logs', 3);
    }

    private function assertReportContainsPlanError(string $path): void
    {
        $reader = new Reader;
        try {
            $reader->open($path);
            $rows = [];
            foreach ($reader->getSheetIterator() as $sheet) {
                foreach ($sheet->getRowIterator() as $row) {
                    $rows[] = $row->toArray();
                }
            }
            $this->assertCount(2, $rows);
            $this->assertSame('Группы', $rows[1][0]);
            $this->assertStringContainsString('Сохранённый план импорта групп повреждён', $rows[1][3]);
        } finally {
            $reader->close();
            unlink($path);
        }
    }

    public function test_unexpected_error_leaves_plan_pending_and_retry_applies_it_once(): void
    {
        [$group, $change] = $this->groupChange();
        [$import, $item] = $this->persistedPlan(['changes' => [$change]]);
        $this->mock(ProductGroupManagementService::class)->shouldReceive('applyBulk')->once()
            ->andThrow(new RuntimeException('Transient failure'));
        try {
            app(ProductGroupImportService::class)->process($import);
            $this->fail('Unexpected errors must reach the queue retry mechanism.');
        } catch (RuntimeException $exception) {
            $this->assertSame('Transient failure', $exception->getMessage());
        }
        $this->assertSame('pending', $item->fresh()->status);
        $this->assertSame(0, $import->fresh()->processed_rows);
        $this->assertSame(0, $import->fresh()->failed_rows);
        $this->assertSame('Original', $group->fresh()->name);
        $this->assertDatabaseCount('audit_logs', 0);
        $this->app->forgetInstance(ProductGroupManagementService::class);
        $service = app(ProductGroupImportService::class);
        $service->process($import->fresh());
        $service->process($import->fresh());
        $this->assertSame('Changed', $group->fresh()->name);
        $this->assertSame('completed', $item->fresh()->status);
        $this->assertSame(1, $import->fresh()->updated_rows);
        $this->assertDatabaseCount('audit_logs', 1);
    }

    /** @return array{ProductImport, ProductImportItem} */
    private function persistedPlan(mixed $payload): array
    {
        $import = ProductImport::query()->create(['user_id' => User::factory()->create()->id,
            'original_filename' => 'groups.xlsx', 'disk' => 'local', 'path' => 'unused',
            'status' => 'processing', 'operation' => 'group', 'total_rows' => 2]);
        $item = $import->items()->create(['row_number' => 1, 'name' => 'Группы вариантов',
            'payload' => $payload ?? [], 'attribute_payload' => [], 'status' => 'pending']);
        if ($payload === null) {
            // JSON null is distinct from SQL NULL, which the schema forbids.
            DB::table('product_import_items')->where('id', $item->id)->update(['payload' => 'null']);
        }

        return [$import, $item];
    }

    /** @return array{ProductGroup, array<string, mixed>} */
    private function groupChange(): array
    {
        $category = Category::factory()->create();
        $axis = Attribute::factory()->create(['type' => 'string']);
        $category->attributes()->attach($axis);
        $products = Product::factory()->count(2)->create(['category_id' => $category->id, 'brand_id' => null]);
        foreach ($products as $index => $product) {
            $product->attributeValues()->create(['attribute_id' => $axis->id, 'value' => 'v'.$index]);
        }
        $group = ProductGroup::factory()->create(['code' => 'OLD', 'name' => 'Original']);
        $group->axes()->attach($axis);
        $group->products()->attach($products->modelKeys());

        return [$group, ['action' => 'update', 'group_id' => $group->id, 'code' => 'OLD', 'name' => 'Changed',
            'axis_attribute_ids' => [$axis->id], 'product_ids' => $products->modelKeys()]];
    }
}
