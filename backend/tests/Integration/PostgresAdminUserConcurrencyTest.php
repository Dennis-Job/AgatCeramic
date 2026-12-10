<?php

namespace Tests\Integration;

use App\Enums\AdminUserStatus;
use App\Models\Role;
use App\Models\User;
use App\Services\AdminUserManagementService;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Component\Process\Process;
use Tests\TestCase;

class PostgresAdminUserConcurrencyTest extends TestCase
{
    #[DataProvider('firstOperations')]
    public function test_competing_employee_changes_leave_one_active_super_admin(string $operation): void
    {
        if (getenv('CI') !== 'true' || DB::getDriverName() !== 'pgsql') {
            $this->markTestSkipped('This integration test requires the PostgreSQL CI environment.');
        }

        $this->seed([RoleSeeder::class, PermissionSeeder::class]);
        $role = Role::query()->where('slug', 'super-admin')->sole();
        $analyst = Role::query()->where('slug', 'analyst')->sole();
        $catalogManager = Role::query()->where('slug', 'catalog-manager')->sole();
        $first = User::factory()->create();
        $second = User::factory()->create();
        $role->users()->attach([$first->id, $second->id]);

        $worker = new Process([
            PHP_BINARY,
            base_path('tests/Support/admin_user_concurrency_worker.php'),
            (string) $second->id,
            (string) $catalogManager->id,
        ], timeout: 25);

        try {
            DB::beginTransaction();
            $service = app(AdminUserManagementService::class);
            match ($operation) {
                'demote' => $service->update($first, $first, ['role_ids' => [$analyst->id]]),
                'block' => $service->update($second, $first, ['status' => AdminUserStatus::Blocked->value]),
                'delete' => $service->delete($second, $first),
            };

            // The two self-demotions lock different users and replacement roles.
            $worker->start();
            $this->assertTrue($worker->waitUntil(
                static fn (string $type, string $output): bool => $type === Process::OUT && str_contains($output, "\n"),
            ), $worker->getErrorOutput());
            $workerPid = (int) strtok($worker->getOutput(), "\n");
            $this->assertGreaterThan(0, $workerPid);
            $this->assertWorkerWaitsForTransaction($worker, $workerPid);
            DB::commit();

            $worker->wait();
            $this->assertTrue($worker->isSuccessful(), $worker->getErrorOutput());
            $this->assertSame(
                ['status' => 'rejected', 'fields' => ['role_ids']],
                json_decode(explode("\n", $worker->getOutput(), 2)[1], true, flags: JSON_THROW_ON_ERROR),
            );
            $this->assertSame(
                [$second->id],
                $role->users()->where('status', AdminUserStatus::Active->value)->pluck('users.id')->all(),
            );
        } finally {
            if (DB::transactionLevel() > 0) {
                DB::rollBack();
            }
            $worker->stop(1);
            User::query()->whereKey([$first->id, $second->id])->delete();
        }
    }

    /** @return array<string, array{string}> */
    public static function firstOperations(): array
    {
        return [
            'role change' => ['demote'],
            'block' => ['block'],
            'delete' => ['delete'],
        ];
    }

    private function assertWorkerWaitsForTransaction(Process $worker, int $workerPid): void
    {
        $deadline = microtime(true) + 5;
        do {
            $activity = DB::selectOne(
                'select pg_backend_pid() = any(pg_blocking_pids(?)) as blocked_by_parent',
                [$workerPid],
            );
            if ($activity?->blocked_by_parent === true) {
                return;
            }
            if (! $worker->isRunning()) {
                $this->fail('The second update ended before the first transaction committed: '.$worker->getErrorOutput());
            }
            usleep(20_000);
        } while (microtime(true) < $deadline);

        $this->fail('The second update did not wait for the first transaction.');
    }
}
