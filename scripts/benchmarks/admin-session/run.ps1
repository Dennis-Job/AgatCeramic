param(
    [ValidateRange(1024, 65535)]
    [int] $ApiPort = 18412,
    [ValidateRange(1024, 65535)]
    [int] $BrowserPort = 18413,
    [ValidateRange(1, 6)]
    [int] $Rounds = 6
)

$ErrorActionPreference = 'Stop'
if ($ApiPort -eq $BrowserPort) {
    throw 'The benchmark needs distinct API and browser ports.'
}

$backend = (Resolve-Path (Join-Path $PSScriptRoot '../../../backend')).Path
$suffix = [guid]::NewGuid().ToString('N').Substring(0, 10)
$postgres = "agat-admin-benchmark-pg-$suffix"
$api = "agat-admin-benchmark-api-$suffix"
$database = 'agatceramic_admin_benchmark'
$env:ADMIN_BENCHMARK_PASSWORD = [guid]::NewGuid().ToString('N') + 'Aa1!'
$env:ADMIN_BENCHMARK_DB_PASSWORD = [guid]::NewGuid().ToString('N')
$env:ADMIN_BENCHMARK_APP_KEY = 'base64:' + [Convert]::ToBase64String(
    [System.Security.Cryptography.RandomNumberGenerator]::GetBytes(32)
)

function Invoke-Docker {
    docker @args
    if ($LASTEXITCODE -ne 0) { throw 'A benchmark Docker command failed.' }
}

try {
    Invoke-Docker run --rm --detach --pull never --name $postgres `
        --publish "127.0.0.1:${ApiPort}:8000" --tmpfs /var/lib/postgresql/data `
        --env POSTGRES_DB=$database --env POSTGRES_PASSWORD=$env:ADMIN_BENCHMARK_DB_PASSWORD `
        postgres:17.9-alpine | Out-Null

    $ready = $false
    for ($attempt = 0; $attempt -lt 60; $attempt++) {
        docker exec $postgres pg_isready -h 127.0.0.1 -U postgres -d $database | Out-Null
        if ($LASTEXITCODE -eq 0) { $ready = $true; break }
        Start-Sleep -Milliseconds 250
    }
    if (-not $ready) { throw 'The disposable PostgreSQL instance did not start.' }

    $apiArgs = @(
        'run', '--rm', '--detach', '--pull', 'never', '--name', $api,
        '--network', "container:$postgres",
        '--mount', "type=bind,source=$backend,target=/var/www/backend,readonly",
        '--mount', "type=bind,source=$PSScriptRoot,target=/benchmark,readonly",
        '--tmpfs', '/var/www/backend/storage',
        '--workdir', '/var/www/backend', '--entrypoint', 'sh',
        '--env', 'ADMIN_BENCHMARK_PASSWORD', '--env', 'ADMIN_BENCHMARK_BACKEND=/var/www/backend',
        '--env', 'APP_ENV=testing', '--env', 'APP_DEBUG=false',
        '--env', 'APP_CONFIG_CACHE=/tmp/admin-benchmark-config.php',
        '--env', 'APP_ROUTES_CACHE=/tmp/admin-benchmark-routes.php',
        '--env', "APP_KEY=$env:ADMIN_BENCHMARK_APP_KEY", '--env', "CART_TOKEN_HMAC_KEY=$env:ADMIN_BENCHMARK_APP_KEY",
        '--env', "APP_URL=http://127.0.0.1:$ApiPort", '--env', 'LOG_CHANNEL=stderr',
        '--env', 'DB_CONNECTION=pgsql', '--env', 'DB_HOST=127.0.0.1', '--env', 'DB_PORT=5432',
        '--env', "DB_DATABASE=$database", '--env', 'DB_USERNAME=postgres', '--env', 'DB_URL=',
        '--env', "DB_PASSWORD=$env:ADMIN_BENCHMARK_DB_PASSWORD",
        '--env', 'SESSION_DRIVER=database', '--env', 'SESSION_CONNECTION=pgsql',
        '--env', 'SESSION_TABLE=sessions', '--env', 'SESSION_DOMAIN=', '--env', 'SESSION_LIFETIME=120',
        '--env', 'SESSION_COOKIE=admin_benchmark_session', '--env', 'SESSION_SECURE_COOKIE=false',
        '--env', 'SESSION_PATH=/', '--env', 'SESSION_SAME_SITE=lax', '--env', 'SESSION_ENCRYPT=false',
        '--env', 'CACHE_STORE=file', '--env', 'QUEUE_CONNECTION=sync', '--env', 'MAIL_MAILER=array',
        '--env', "CORS_ALLOWED_ORIGINS=http://127.0.0.1:$BrowserPort",
        '--env', "SANCTUM_STATEFUL_DOMAINS=127.0.0.1:$BrowserPort",
        'agatceramic-backend:latest', '-ec',
        'mkdir -p storage/framework/views && php artisan migrate --force --quiet && exec php -S 0.0.0.0:8000 /benchmark/fixture.php'
    )
    Invoke-Docker @apiArgs | Out-Null

    $ready = $false
    for ($attempt = 0; $attempt -lt 60; $attempt++) {
        curl.exe --noproxy '*' --max-time 2 --silent --fail --output NUL "http://127.0.0.1:$ApiPort/up"
        if ($LASTEXITCODE -eq 0) { $ready = $true; break }
        Start-Sleep -Milliseconds 250
    }
    if (-not $ready) {
        docker logs --tail 20 $api
        throw 'The disposable Laravel API did not start.'
    }

    node (Join-Path $PSScriptRoot 'measure.mjs') $api $ApiPort $BrowserPort $Rounds
    if ($LASTEXITCODE -ne 0) { throw 'The browser benchmark failed.' }
} finally {
    docker stop $api $postgres 2>$null | Out-Null
    Remove-Item Env:ADMIN_BENCHMARK_PASSWORD, Env:ADMIN_BENCHMARK_DB_PASSWORD, Env:ADMIN_BENCHMARK_APP_KEY
}
