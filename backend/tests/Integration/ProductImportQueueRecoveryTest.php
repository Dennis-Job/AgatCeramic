<?php

namespace Tests\Integration;

use App\Jobs\ProcessProductImport;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductImport;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Redis;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Component\Process\Process;

class ProductImportQueueRecoveryTest extends ProductImportQueueTestCase
{
    #[DataProvider('importModes')]
    public function test_postgres_unique_violation_rolls_back_row_and_allows_next_row(bool $template): void
    {
        $category = Category::factory()->create(['sku_prefix' => '7']);
        $sku = $this->skuCounter();
        // Inject a late PostgreSQL 23505 after INSERT/SKU allocation in the worker session.
        DB::unprepared("
            CREATE FUNCTION queue_test_unique_conflict() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
                IF NEW.name = 'Unique conflict queue tile' THEN
                    RAISE unique_violation USING MESSAGE = 'Synthetic queue test unique violation';
                END IF;
                RETURN NEW;
            END $$;
            CREATE TRIGGER queue_test_unique_conflict AFTER INSERT ON products
                FOR EACH ROW EXECUTE FUNCTION queue_test_unique_conflict();
        ");
        try {
            $import = $this->upload($category, [
                ...($template ? [] : [null]),
                ['name' => 'Unique conflict queue tile', 'slug' => 'unique-conflict-queue-tile', 'unit' => 'piece', 'price' => 25],
                ...($template ? [] : [null]),
                ['name' => 'Valid after unique conflict', 'slug' => 'valid-after-unique-conflict', 'unit' => 'piece', 'price' => 25],
            ], template: $template);
            $this->runWorker();
        } finally {
            DB::unprepared('DROP TRIGGER queue_test_unique_conflict ON products; DROP FUNCTION queue_test_unique_conflict();');
        }

        $this->assertCompleted($import, created: 1, failed: 1);
        $this->assertDatabaseCount('products', 1);
        $saved = Product::query()->sole();
        $this->assertSame('Valid after unique conflict', $saved->name);
        $this->assertSame('7'.str_pad((string) $sku, 6, '0', STR_PAD_LEFT), $saved->sku);
        $this->assertSame($sku + 1, $this->skuCounter());
        $this->assertSame(1, $this->productAudits($import)->count());
        $this->assertSame($saved->id, $this->productAudits($import)->sole()->entity_id);
        $this->importStatus($import)->assertJsonPath('data.row_errors.0.row', $template ? 2 : 3);
        $this->assertPrivateErrorReport($import, ['Unique conflict queue tile'], $template ? [] : [3]);
        $this->assertDuplicateDeliveryIsHarmless($import);
    }

    #[DataProvider('importModes')]
    public function test_worker_continues_across_chunk_boundary_without_duplicates(bool $template): void
    {
        $category = Category::factory()->create(['sku_prefix' => '7']);
        $sku = $this->skuCounter();
        $rows = array_map(static fn (int $index): array => [
            'name' => 'Chunk queue tile '.$index, 'slug' => 'chunk-queue-tile-'.$index, 'unit' => 'piece', 'price' => 25,
        ], range(1, 101));
        if (! $template) {
            $rows = array_merge(...array_map(static fn (array $row): array => [null, $row], $rows));
        }
        $import = $this->upload($category, $rows, template: $template);
        $this->runWorker(maxJobs: 1);

        $this->importStatus($import)->assertJsonPath('data.status', 'processing')
            ->assertJsonPath('data.total_rows', 101)->assertJsonPath('data.processed_rows', 100)
            ->assertJsonPath('data.created_rows', 100)->assertJsonPath('data.failed_rows', 0);
        $this->assertSame($template ? 101 : 201, $import->refresh()->last_processed_row);
        $this->assertDatabaseCount('products', 100);
        $this->assertSame($sku + 100, $this->skuCounter());
        $this->assertSame(100, $this->productAudits($import)->count());
        Storage::disk('local')->assertExists($import->path);
        $this->assertSame(1, $this->queueSize());
        $this->assertIdentifierOnlyPayload(
            $this->soleReadyPayload(), ProcessProductImport::class,
            'productImportId', $import->id, [$import->path, $this->actor->email],
        );
        if (! $template) {
            $this->assertSame(range(3, 203, 2), $import->items()->orderBy('row_number')->pluck('row_number')->all());
            $this->assertSame(100, $import->items()->where('status', 'completed')->count());
            $this->assertSame(1, $import->items()->where('status', 'pending')->count());
        }

        $this->runWorker();
        $this->assertCompleted($import, created: 101);
        $this->assertSame(2, $import->refresh()->attempts);
        $this->assertSame($template ? 102 : 203, $import->last_processed_row);
        $this->assertSame(101, Product::query()->distinct()->count('sku'));
        $this->assertSame(101, $this->productAudits($import)->count());
        $this->assertSame($sku + 101, $this->skuCounter());
        $this->assertDuplicateDeliveryIsHarmless($import);
    }

    #[DataProvider('importModes')]
    public function test_killed_worker_rolls_back_uncommitted_row_and_reserved_job_resumes(bool $template): void
    {
        $category = Category::factory()->create(['sku_prefix' => '7']);
        $sku = $this->skuCounter();
        $rows = array_map(static fn (int $index): array => [
            'name' => 'Interrupted queue tile '.$index, 'slug' => 'interrupted-queue-tile-'.$index,
            'unit' => 'piece', 'price' => 25,
        ], range(1, 3));
        if (! $template) {
            $rows = array_merge(...array_map(static fn (array $row): array => [null, $row], $rows));
        }
        $import = $this->upload($category, $rows, template: $template);
        $this->interruptAtSecondCheckpoint($import);

        $this->importStatus($import)->assertJsonPath('data.status', 'processing')
            ->assertJsonPath('data.processed_rows', 1)->assertJsonPath('data.created_rows', 1);
        $this->assertSame($template ? 2 : 3, $import->refresh()->last_processed_row);
        $this->assertDatabaseCount('products', 1);
        $this->assertSame(1, $this->productAudits($import)->count());
        $this->assertSame($sku + 1, $this->skuCounter());
        Storage::disk('local')->assertExists($import->path);
        if (! $template) {
            $this->assertSame([3, 5, 7], $import->items()->orderBy('row_number')->pluck('row_number')->all());
            $this->assertSame(['completed', 'pending', 'pending'], $import->items()->orderBy('row_number')->pluck('status')->all());
        }
        $this->assertSame([], $this->readyPayloads(), 'The killed worker must not enqueue a continuation.');
        $redis = Redis::connection('queue');
        $reserved = $redis->zrange('queues:default:reserved', 0, -1);
        $this->assertCount(1, $reserved, 'Retry must use the original reserved job.');
        $this->assertSame(1, json_decode($reserved[0], true, 512, JSON_THROW_ON_ERROR)['attempts']);
        // Expire only this reservation instead of sleeping for production retry_after (90s).
        // Laravel still performs its real expired-reservation migration and second delivery.
        $redis->zadd('queues:default:reserved', time() - 1, $reserved[0]);
        $this->runWorker();

        $this->assertCompleted($import, created: 3);
        $this->assertSame(2, $import->refresh()->attempts);
        $this->assertSame($template ? 4 : 7, $import->last_processed_row);
        $this->assertDatabaseCount('products', 3);
        $this->assertSame(3, Product::query()->distinct()->count('sku'));
        $this->assertSame(3, $this->productAudits($import)->count());
        $this->assertSame($sku + 3, $this->skuCounter());
        $this->assertDuplicateDeliveryIsHarmless($import);
    }

    private function interruptAtSecondCheckpoint(ProductImport $import): void
    {
        // A session lock held by the test blocks the worker after writing row 2 but before
        // its checkpoint commits. Row 1 is already visible to other PostgreSQL sessions.
        DB::select('SELECT pg_advisory_lock(138, ?)', [$import->id]);
        $worker = null;
        try {
            DB::unprepared("
                CREATE FUNCTION queue_test_checkpoint_barrier() RETURNS trigger LANGUAGE plpgsql AS $$
                BEGIN
                    IF NEW.id = {$import->id} AND NEW.processed_rows = 2 THEN
                        PERFORM pg_advisory_xact_lock(138, NEW.id::integer);
                    END IF;
                    RETURN NEW;
                END $$;
                CREATE TRIGGER queue_test_checkpoint_barrier BEFORE UPDATE ON product_imports
                    FOR EACH ROW EXECUTE FUNCTION queue_test_checkpoint_barrier();
            ");
            $worker = $this->worker();
            $worker->start();
            $this->waitForCheckpointBarrier($worker, $import);
        } finally {
            // SIGKILL tests an abrupt process loss, without graceful job cleanup.
            if ($worker?->isRunning()) {
                $worker->signal(9);
                $worker->wait();
            }
            DB::select('SELECT pg_advisory_unlock(138, ?)', [$import->id]);
            DB::unprepared('DROP TRIGGER IF EXISTS queue_test_checkpoint_barrier ON product_imports; DROP FUNCTION IF EXISTS queue_test_checkpoint_barrier();');
        }
        $this->assertSame(9, $worker->getTermSignal());
    }

    private function waitForCheckpointBarrier(Process $worker, ProductImport $import): void
    {
        $deadline = microtime(true) + 15;
        do {
            $waiting = DB::table('pg_locks')->where('locktype', 'advisory')
                ->where('classid', 138)->where('objid', $import->id)->where('granted', false)->exists();
            if ($waiting) {
                return;
            }
            $this->assertTrue($worker->isRunning(), 'Worker exited before the checkpoint barrier.');
            $worker->checkTimeout();
            usleep(20_000);
        } while (microtime(true) < $deadline);
        $this->fail('Worker did not reach the checkpoint barrier within 15 seconds.');
    }

    public static function importModes(): iterable
    {
        yield 'generic saved plan' => [false];
        yield 'category template' => [true];
    }
}
