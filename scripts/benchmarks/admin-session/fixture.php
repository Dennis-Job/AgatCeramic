<?php

declare(strict_types=1);

use App\Enums\AdminUserStatus;
use App\Models\Brand;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Contracts\Console\Kernel as ConsoleKernel;
use Illuminate\Contracts\Http\Kernel as HttpKernel;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

$backend = getenv('ADMIN_BENCHMARK_BACKEND') ?: dirname(__DIR__, 3).'/backend';
require $backend.'/vendor/autoload.php';
$app = require $backend.'/bootstrap/app.php';

if (PHP_SAPI === 'cli-server') {
    $request = Request::capture();
    $app->instance('request', $request);
    $kernel = $app->make(HttpKernel::class);
} else {
    $kernel = $app->make(ConsoleKernel::class);
}
$kernel->bootstrap();

if (! $app->environment('testing')
    || DB::getDriverName() !== 'pgsql'
    || DB::getDatabaseName() !== 'agatceramic_admin_benchmark'
    || DB::getConfig('host') !== '127.0.0.1'
    || DB::getConfig('url')
    || config('session.driver') !== 'database'
    || config('cache.default') !== 'file'
    || getenv('ADMIN_BENCHMARK_PASSWORD') === false) {
    throw new RuntimeException('Run only on the dedicated local PostgreSQL benchmark fixture.');
}

if (PHP_SAPI === 'cli-server') {
    // Keep SQL counts deterministic for the comparison.
    config(['session.lottery' => [0, 100]]);
    $metrics = ['sql' => 0, 'sqlMs' => 0.0, 'userReads' => 0, 'activeReads' => 0, 'activeMs' => 0.0];
    DB::listen(static function (QueryExecuted $query) use (&$metrics, $backend): void {
        $metrics['sql']++;
        $metrics['sqlMs'] += $query->time;
        if (! preg_match('/^select .* from "users" where /i', $query->sql)) {
            return;
        }

        $metrics['userReads']++;
        foreach (debug_backtrace(DEBUG_BACKTRACE_IGNORE_ARGS) as $frame) {
            if ($frame['function'] === 'fresh'
                && ($frame['file'] ?? null) === $backend.'/app/Http/Middleware/EnsureActiveAdmin.php') {
                $metrics['activeReads']++;
                $metrics['activeMs'] += $query->time;

                return;
            }
        }
    });

    $response = $kernel->handle($request);
    $response->headers->set('X-Admin-Benchmark', json_encode($metrics, JSON_THROW_ON_ERROR));
    $response->send();
    $kernel->terminate($request, $response);

    return;
}

$action = $argv[1] ?? '';
if ($action === 'seed') {
    if (User::query()->exists() || Brand::query()->exists()) {
        throw new RuntimeException('Expected an empty fixture.');
    }

    $kernel->call('db:seed', ['--class' => RoleSeeder::class, '--force' => true]);
    $kernel->call('db:seed', ['--class' => PermissionSeeder::class, '--force' => true]);
    $role = Role::query()->where('slug', 'administrator')->sole();
    foreach (['first', 'second', 'expired', 'revoked', 'blocked', 'blocked-reuse'] as $name) {
        $user = User::query()->create([
            'name' => $name,
            'email' => $name.'@example.test',
            'password' => getenv('ADMIN_BENCHMARK_PASSWORD'),
            'status' => AdminUserStatus::Active,
        ]);
        $user->roles()->attach($role);
    }
    echo Brand::query()->create(['name' => 'Benchmark', 'slug' => 'benchmark', 'is_active' => true])->id;

    return;
}

if ($action === 'snapshot') {
    $updates = DB::table('audit_logs')->where('action', 'brand.updated');
    echo json_encode([
        'description' => Brand::query()->where('slug', 'benchmark')->sole()->description,
        'updates' => $updates->count(),
        'lastActor' => $updates->latest('id')->value('actor_id'),
    ], JSON_THROW_ON_ERROR);

    return;
}

$user = User::query()->where('email', $action.'@example.test')->sole();
$sessions = DB::table('sessions')->where('user_id', $user->id);
$affected = match ($action) {
    'expired' => $sessions->update(['last_activity' => now()->subMinutes(config('session.lifetime') + 1)->timestamp]),
    'revoked' => $sessions->delete(),
    'blocked', 'blocked-reuse' => User::query()->whereKey($user->id)->update(['status' => AdminUserStatus::Blocked]),
    default => throw new RuntimeException('Unknown benchmark action.'),
};
if ($affected !== 1) {
    throw new RuntimeException('Expected a single synthetic account or session.');
}
