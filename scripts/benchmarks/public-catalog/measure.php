<?php

declare(strict_types=1);

use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

require 'vendor/autoload.php';
$app = require 'bootstrap/app.php';
$kernel = $app->make(Kernel::class);
$kernel->bootstrap();

if (! $app->environment('testing') || DB::getDriverName() !== 'pgsql'
    || DB::getConfig('host') !== 'task-a128-postgres' || DB::getConfig('url')
    || DB::selectOne('SELECT current_database() AS name')->name !== 'task_a128_test'
    || DB::table('products')->count() !== 200000
    || DB::table('products')->where('slug', 'not like', 'catalog-a128-%')->exists()) {
    throw new RuntimeException('Expected the isolated TASK-A128 synthetic fixture.');
}

$output = $argv[1] ?? throw new InvalidArgumentException('Specify an output JSON path.');
$baseline = isset($argv[2]) ? json_decode(file_get_contents($argv[2]), true, flags: JSON_THROW_ON_ERROR) : null;
$settings = DB::select("SELECT name, setting, unit FROM pg_settings WHERE name IN
    ('server_version', 'shared_buffers', 'work_mem', 'effective_cache_size', 'max_parallel_workers_per_gather',
     'jit', 'random_page_cost', 'track_io_timing', 'lc_collate') ORDER BY name");
$fixture = DB::selectOne(<<<'SQL'
    SELECT count(*) AS products, count(*) FILTER (WHERE p.is_active AND c.is_active) AS visible,
           count(*) FILTER (WHERE NOT p.is_active) AS inactive_products,
           count(*) FILTER (WHERE p.price IS NULL) AS null_price,
           count(*) FILTER (WHERE p.stock_quantity > 0) AS in_stock,
           count(*) FILTER (WHERE p.is_on_sale) AS on_sale,
           count(p.collection_id) AS with_collection,
           (SELECT count(*) FROM categories) AS categories,
           (SELECT count(*) FROM categories WHERE NOT is_active) AS inactive_categories,
           (SELECT count(*) FROM brands) AS brands,
           (SELECT count(*) FROM product_collections) AS collections,
           (SELECT count(*) FROM product_attribute_values) AS attribute_values,
           (SELECT count(*) FROM product_images) AS images,
           (SELECT count(*) FROM seo_metadata) AS seo_rows,
           pg_total_relation_size('products') AS products_bytes,
           pg_total_relation_size('product_attribute_values') AS attribute_values_bytes
    FROM products p JOIN categories c ON c.id = p.category_id
    SQL);

$scenarios = [];
foreach (['name_asc', 'name_desc', 'newest', 'price_asc', 'price_desc'] as $sort) {
    $scenarios[$sort.'_first'] = ['sort' => $sort];
    $scenarios[$sort.'_deep'] = ['sort' => $sort, 'page' => 5000];
}
$section = ['category' => 'section-1', 'category_descendants' => 1];
$attributes = DB::table('attributes')->pluck('id', 'slug');
$scenarios += [
    'broad_deep' => $section + ['sort' => 'price_asc', 'price_from' => '280', 'in_stock' => 1, 'page' => 1000],
    'narrow' => $section + [
        'brand' => 'brand-5', 'in_stock' => 1, 'is_on_sale' => 1,
        'price_from' => '350', 'price_to' => '1500', 'sort' => 'price_asc',
        'attributes' => json_encode([
            $attributes['color'] => ['values' => ['white', 'grey']],
            $attributes['thickness'] => ['min' => '6', 'max' => '13'],
        ], JSON_THROW_ON_ERROR),
    ],
    'collection' => ['brand' => 'brand-5', 'collection_slug' => 'collection-5', 'sort' => 'name_asc'],
    'filter_options_global' => [],
    'filter_options_subtree' => $section,
    'listing_with_filters' => $section + ['include_filters' => 1],
];

$results = [];
foreach ($scenarios as $label => $filters) {
    $endpoint = str_starts_with($label, 'filter_options_') ? '/catalog/filter-options' : '/catalog';
    $uri = 'http://localhost/api/v1'.$endpoint.'?'.http_build_query($filters);
    $ip = '192.0.2.'.(count($results) + 1);
    $samples = [];
    DB::enableQueryLog();
    for ($sample = 0; $sample <= 7; $sample++) {
        $request = Request::create($uri, server: ['HTTP_ACCEPT' => 'application/json', 'REMOTE_ADDR' => $ip]);
        DB::flushQueryLog();
        $response = $kernel->handle($request);
        $statements = DB::getQueryLog();
        $kernel->terminate($request, $response);
        $content = $response->getContent();
        if ($response->getStatusCode() !== 200 || $content === false) {
            throw new RuntimeException("$label failed with {$response->getStatusCode()}: $content");
        }
        $hash = hash('sha256', $content);
        $shape = array_map(fn (array $statement): array => [$statement['query'], $statement['bindings']], $statements);
        if ($sample === 0) {
            $expectedHash = $hash;
            $expectedShape = $shape;
            $statementTimes = array_fill(0, count($statements), []);

            continue;
        }
        if ($hash !== $expectedHash || $shape !== $expectedShape) {
            throw new RuntimeException("Response or SQL changed within $label.");
        }
        foreach (array_column($statements, 'time') as $ordinal => $time) {
            $statementTimes[$ordinal][] = $time;
        }
        $samples[] = array_sum(array_column($statements, 'time'));
    }
    DB::disableQueryLog();
    DB::flushQueryLog();

    $data = json_decode($content, true, flags: JSON_THROW_ON_ERROR);
    $result = [
        'hash' => $hash,
        'total' => $data['meta']['total'] ?? null,
        'product_ids' => array_column($data['data'] ?? [], 'id'),
        'navigation_total' => $data['category_navigation']['total'],
        'filter_attributes' => count($data['filters']['attributes'] ?? []),
    ];
    if ($endpoint === '/catalog' && $result['product_ids'] === []) {
        throw new RuntimeException("Expected a non-empty window for $label.");
    }
    if ($baseline !== null && $result !== $baseline['scenarios'][$label]['result']) {
        throw new RuntimeException("Response changed from baseline for $label.");
    }

    $plans = [];
    foreach ($statements as $ordinal => $statement) {
        $sql = $statement['query'];
        $bindings = $statement['bindings'];
        if (! str_starts_with($sql, 'select ')) {
            throw new RuntimeException("Unexpected non-SELECT for $label.");
        }
        $explain = DB::selectOne('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) '.$sql, $bindings);
        $plans[] = [
            'sql' => $sql,
            'bindings' => $bindings,
            'samples_ms' => $statementTimes[$ordinal],
            'explain' => json_decode($explain->{'QUERY PLAN'}, true, flags: JSON_THROW_ON_ERROR)[0],
        ];
    }
    $ordered = $samples;
    sort($ordered);
    $median = $ordered[3];
    printf("%-25s %2d SQL %8.2f ms  total=%s nav=%d\n", $label, count($plans), $median, $result['total'] ?? '-', $result['navigation_total']);
    $results[$label] = ['uri' => $uri, 'result' => $result, 'median_ms' => $median, 'samples_ms' => $samples, 'plans' => $plans];
}

$json = json_encode(['php' => PHP_VERSION, 'postgres' => $settings, 'fixture' => $fixture, 'scenarios' => $results],
    JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
if (file_put_contents($output, $json.PHP_EOL) === false) {
    throw new RuntimeException('Unable to write query plans.');
}
