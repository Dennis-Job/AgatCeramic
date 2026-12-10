<?php

use App\Models\User;
use App\Services\AdminUserManagementService;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

require dirname(__DIR__, 2).'/vendor/autoload.php';

$app = require dirname(__DIR__, 2).'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

[, $userId, $roleId] = $argv;
DB::selectOne("select set_config('statement_timeout', '10000', false)");

$user = User::query()->findOrFail((int) $userId);
fwrite(STDOUT, DB::scalar('select pg_backend_pid()')."\n");
fflush(STDOUT);

try {
    app(AdminUserManagementService::class)->update($user, $user, ['role_ids' => [(int) $roleId]]);
    $outcome = ['status' => 'updated'];
} catch (ValidationException $exception) {
    $outcome = ['status' => 'rejected', 'fields' => array_keys($exception->errors())];
}

fwrite(STDOUT, json_encode($outcome, JSON_THROW_ON_ERROR));
