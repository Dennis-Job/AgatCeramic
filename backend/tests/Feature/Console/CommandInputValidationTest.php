<?php

namespace Tests\Feature\Console;

use App\Enums\AdminUserStatus;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use InvalidArgumentException;
use Tests\TestCase;

class CommandInputValidationTest extends TestCase
{
    use RefreshDatabase;

    public function test_tombstone_export_rejects_array_timestamp_from_programmatic_input(): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('Expected an ISO-8601 timestamp for --after.');

        Artisan::call('retention:tombstones-export', ['--after' => ['2026-12-30']]);
    }

    public function test_tombstone_replay_rejects_array_path_from_programmatic_input(): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('Tombstone journal is not a readable file.');

        Artisan::call('retention:tombstones-replay', ['path' => ['journal.jsonl']]);
    }

    public function test_collection_migration_rejects_scalar_category_list_before_writing(): void
    {
        $actor = User::factory()->create(['status' => AdminUserStatus::Active]);

        $this->artisan('catalog:collections-migrate', [
            '--apply' => true,
            '--backup-verified' => true,
            '--actor' => $actor->id,
            '--enable-category' => '1',
        ])->expectsOutput('Передайте коды категорий через --enable-category.')->assertFailed();

        $this->assertDatabaseCount('product_collections', 0);
        $this->assertDatabaseCount('audit_logs', 0);
    }
}
