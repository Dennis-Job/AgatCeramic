param([string]$Output = '.tmp/task-a128')

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../../..')).Path
if (-not (Test-Path (Join-Path $root 'backend/vendor/autoload.php') -PathType Leaf)) {
    throw 'Install the locked Composer dependencies in backend/vendor before running the benchmark.'
}
$destination = (New-Item -ItemType Directory -Force -Path $Output).FullName
$name = 'agat-a128-' + [guid]::NewGuid().ToString('N').Substring(0, 8)
$postgres = "$name-pg"
$laravel = "$name-api"
$password = [guid]::NewGuid().ToString('N')
$key = 'base64:' + [Convert]::ToBase64String([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(32))

function Invoke-Docker {
    docker @args
    if ($LASTEXITCODE -ne 0) { throw "Docker returned ${LASTEXITCODE}." }
}

function Invoke-Sql([string]$Statement) {
    Invoke-Docker exec $postgres psql -X -U postgres -d task_a128_test -v ON_ERROR_STOP=1 -c $Statement
}

function Measure-Phase([string]$Phase) {
    Write-Output "PHASE $Phase"
    $arguments = @('/bench/measure.php', "/tmp/$Phase.json")
    if ($Phase -ne 'baseline') { $arguments += '/tmp/baseline.json' }
    Invoke-Docker exec $laravel php @arguments
    Invoke-Docker cp "${laravel}:/tmp/$Phase.json" $destination
}

$containers = [System.Collections.Generic.List[string]]::new()
$networkCreated = $false
try {
    Invoke-Docker network create --internal $name | Out-Null
    $networkCreated = $true
    Invoke-Docker run --detach --rm --pull never --name $postgres --network $name --network-alias task-a128-postgres `
        --shm-size 128m --tmpfs /var/lib/postgresql/data:size=1536m `
        -e POSTGRES_DB=task_a128_test -e "POSTGRES_PASSWORD=$password" postgres:17.9-alpine | Out-Null
    $containers.Add($postgres)

    $ready = $false
    foreach ($attempt in 1..60) {
        docker exec $postgres pg_isready -h 127.0.0.1 -U postgres -d task_a128_test | Out-Null
        if ($LASTEXITCODE -eq 0) { $ready = $true; break }
        Start-Sleep -Milliseconds 250
    }
    if (-not $ready) { throw 'Test PostgreSQL did not become ready.' }

    Invoke-Docker run --detach --rm --pull never --name $laravel --network $name `
        --mount "type=bind,source=$root/backend,target=/var/www/backend,readonly" `
        --mount "type=bind,source=$PSScriptRoot,target=/bench,readonly" --tmpfs /var/www/backend/storage `
        --workdir /var/www/backend --entrypoint sh `
        -e APP_ENV=testing -e APP_DEBUG=false -e "APP_KEY=$key" -e LOG_CHANNEL=stderr `
        -e APP_CONFIG_CACHE=/tmp/a128-config.php -e APP_ROUTES_CACHE=/tmp/a128-routes.php `
        -e DB_CONNECTION=pgsql -e DB_HOST=task-a128-postgres -e DB_PORT=5432 -e DB_DATABASE=task_a128_test `
        -e DB_USERNAME=postgres -e "DB_PASSWORD=$password" -e DB_URL= -e DB_SSLMODE=prefer `
        -e CACHE_STORE=array -e CACHE_LIMITER=array -e SESSION_DRIVER=array -e QUEUE_CONNECTION=sync `
        agatceramic-backend:latest -ec 'mkdir -p storage/framework/views && exec sleep infinity' | Out-Null
    $containers.Add($laravel)
    Invoke-Docker exec $laravel php artisan migrate --force --quiet
    Invoke-Docker cp (Join-Path $PSScriptRoot 'fixture.sql') "${postgres}:/tmp/task-a128-fixture.sql"
    Invoke-Docker exec $postgres psql -X -U postgres -d task_a128_test -v ON_ERROR_STOP=1 -f /tmp/task-a128-fixture.sql

    Measure-Phase baseline

    $indexes = [ordered]@{
        a128_name = 'ON products (name ASC, id ASC) WHERE is_active'
        a128_price = 'ON products ((CASE WHEN price IS NULL THEN 1 ELSE 0 END), price ASC, id ASC) WHERE is_active'
        a128_category = 'ON products (category_id) WHERE is_active'
    }
    foreach ($index in $indexes.Keys) {
        Invoke-Sql "CREATE INDEX $index $($indexes[$index])"
        Invoke-Sql "SELECT pg_relation_size('$index') AS index_bytes"
        Measure-Phase $index
        Invoke-Sql "DROP INDEX $index"
    }
    Measure-Phase baseline_repeat
} finally {
    try {
        if ($containers.Count) { Invoke-Docker stop --time 2 @containers | Out-Null }
    } finally {
        if ($networkCreated) { Invoke-Docker network rm $name | Out-Null }
    }
}
