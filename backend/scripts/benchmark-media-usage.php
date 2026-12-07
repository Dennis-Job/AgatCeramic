<?php

declare(strict_types=1);

use App\Models\HomePage;
use App\Models\Media;
use App\Queries\MediaUsageQuery;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

require __DIR__.'/../vendor/autoload.php';

$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
set_exception_handler(static function (Throwable $error): never {
    fwrite(STDERR, $error->getMessage().PHP_EOL);
    exit(1);
});

if (! $app->environment('testing') || DB::getDriverName() !== 'pgsql'
    || DB::getDatabaseName() !== 'agatceramic_media_usage_benchmark'
    || ! in_array(DB::getConfig('host'), ['localhost', '127.0.0.1'], true)
    || DB::getConfig('url') || DB::table('media')->exists()) {
    throw new RuntimeException('Run on a freshly migrated, disposable local PostgreSQL benchmark database.');
}

/**
 * @return array{median_ms: float, p95_ms: float, result: bool}
 */
function measure(Closure $operation, bool $expected): array
{
    $times = [];
    for ($i = -5; $i < 40; $i++) {
        $start = hrtime(true);
        $result = $operation();
        $ms = (hrtime(true) - $start) / 1e6;
        if ($result !== $expected) {
            throw new RuntimeException('Unexpected media reference result.');
        }
        if ($i >= 0) {
            $times[] = $ms;
        }
    }
    sort($times);

    return ['median_ms' => ($times[19] + $times[20]) / 2, 'p95_ms' => $times[37], 'result' => $expected];
}

function seedBanners(int $count, int $backgroundId): void
{
    DB::insert(<<<'SQL'
        INSERT INTO banners (title, image_url, image_media_id, is_published)
        SELECT 'Bench ' || n,
            CASE WHEN n = ? THEN 'https://bench.invalid/storage/media/Bench%20banner.png?rev=2#hero'
                 WHEN n % 5 = 0 THEN NULL
                 ELSE 'https://cdn.invalid/images/banner-' || md5(n::text) || '.webp' END,
            CASE WHEN n % 5 = 0 THEN ?::bigint END,
            n % 3 <> 0
        FROM generate_series(1, ?) n
        SQL, [$count - 1, $backgroundId, $count]);
}

function seedPages(int $count, int $backgroundId): void
{
    DB::insert(<<<'SQL'
        INSERT INTO pages (title, slug, body, blocks, seo, intro, site_layout, published_snapshot, is_published, published_slug, published_at)
        SELECT d.title, d.slug, '', d.blocks, d.seo, d.intro,
            CASE WHEN d.n % 20 = 0 THEN '{"header":{"logo_url":"https://cdn.invalid/layout.webp"}}'::jsonb END,
            CASE WHEN d.n % 3 <> 1 THEN
                jsonb_build_object('title', d.title, 'slug', d.slug, 'body', '', 'blocks', d.blocks, 'seo', d.seo,
                    'intro', jsonb_build_object('image_url',
                        CASE WHEN d.n = ? THEN 'https://retired.invalid/storage/media/Bench%20snapshot-thumb.png?rev=7#intro'
                             ELSE 'https://cdn.invalid/published-' || d.n || '.webp' END))
            END,
            d.n % 3 <> 1, CASE WHEN d.n % 3 <> 1 THEN d.slug END, CASE WHEN d.n % 3 <> 1 THEN CURRENT_TIMESTAMP END
        FROM (
            SELECT n, 'Bench page ' || n AS title, 'bench-page-' || n AS slug, b.blocks,
                jsonb_build_object('title', 'Bench page ' || n, 'og_image_url', 'https://cdn.invalid/og-' || n || '.webp') AS seo,
                jsonb_build_object('image_url',
                    CASE WHEN n = ? THEN '/storage/media/Bench%20draft.png'
                         ELSE 'https://cdn.invalid/intro-' || n || '.webp' END) AS intro
            FROM generate_series(1, ?) n
            CROSS JOIN LATERAL (
                SELECT jsonb_agg(jsonb_build_object('id', 'b-' || b,
                    'type', 'text', 'enabled', b % 5 <> 0, 'data', jsonb_build_object(
                        'title', 'Section ' || b, 'body', repeat(md5(n || '-' || b), 28),
                        'image_url', 'https://cdn.invalid/' || n || '/' || b || '.webp')) ORDER BY b) AS blocks
                FROM generate_series(1, 4 + n % 5) b
            ) b
        ) d
        SQL, [$count - 2, $count - 4, $count]);

    DB::insert(<<<'SQL'
        INSERT INTO page_media (page_id, media_id)
        SELECT id, ? FROM pages WHERE slug LIKE 'bench-page-%' AND id % 4 = 0
        SQL, [$backgroundId]);
}

$query = new MediaUsageQuery;
$result = ['postgresql' => DB::selectOne('SELECT version() AS version')->version, 'scales' => []];
$references = [
    'categories' => 'image_id',
    'brands' => 'logo_id',
    'product_collections' => 'image_id',
    'brand_media_documents' => 'media_id',
    'category_media_documents' => 'media_id',
    'banners' => 'image_media_id',
    'page_media' => 'media_id',
    'seo_metadata' => 'og_image_media_id',
];

foreach ([[100, 50], [1000, 500], [5000, 2000]] as [$bannerCount, $pageCount]) {
    DB::beginTransaction();
    try {
        $files = [];
        foreach (['catalog', 'seo', 'home', 'banner', 'draft', 'snapshot', 'unused', 'background'] as $name) {
            $files[$name] = Media::query()->create([
                'kind' => 'image',
                'disk' => 'public',
                'path' => "media/Bench {$name}.png",
                'thumbnail_path' => "media/Bench {$name}-thumb.png",
                'mime_type' => 'image/png',
                'size' => 150000,
                'title' => 'Benchmark '.$name,
            ]);
        }

        DB::insert(<<<'SQL'
            INSERT INTO categories (name, slug, is_parent, is_active, image_id)
            SELECT 'Bench category ' || n, 'bench-category-' || n, false, true,
                CASE WHEN n = 1 THEN ?::bigint WHEN n % 10 = 0 THEN ?::bigint END
            FROM generate_series(1, 1000) n
            SQL, [$files['catalog']->id, $files['background']->id]);
        DB::insert(<<<'SQL'
            INSERT INTO brands (name, slug, is_active, logo_id)
            SELECT 'Bench brand ' || n, 'bench-brand-' || n, true, CASE WHEN n % 10 = 0 THEN ?::bigint END
            FROM generate_series(1, 500) n
            SQL, [$files['background']->id]);
        DB::insert(<<<'SQL'
            INSERT INTO product_collections (brand_id, name, slug, image_id)
            SELECT id, 'Bench collection ' || n, 'bench-collection-' || n, CASE WHEN n = 2 THEN ?::bigint END
            FROM brands CROSS JOIN generate_series(1, 6) n WHERE brands.slug LIKE 'bench-brand-%'
            SQL, [$files['background']->id]);
        DB::insert(<<<'SQL'
            INSERT INTO seo_metadata (category_id, og_image_media_id)
            SELECT id, CASE WHEN slug = 'bench-category-2' THEN ?::bigint ELSE ?::bigint END
            FROM categories WHERE slug LIKE 'bench-category-%'
            SQL, [$files['seo']->id, $files['background']->id]);
        seedBanners($bannerCount, $files['background']->id);
        seedPages($pageCount, $files['background']->id);

        $home = HomePage::query()->findOrFail(1);
        $homeContent = $home->content;
        $homeContent['about']['image_url'] = '/storage/media/Bench%20home.png';
        $home->content = $homeContent;
        DB::statement('ANALYZE');

        $scenarios = [];
        foreach (['catalog', 'seo', 'home', 'banner', 'draft', 'snapshot', 'unused'] as $name) {
            $file = $files[$name];
            $expected = $name !== 'unused';
            $run = fn (): bool => $query->isReferenced($file, $home);
            $scenarios[$name] = measure($run, $expected);

            DB::enableQueryLog();
            $run();
            $statements = DB::getQueryLog();
            DB::disableQueryLog();
            DB::flushQueryLog();
            $scenarios[$name]['queries'] = count($statements);
            $scenarios[$name]['result_sets'] = [];
            foreach ($statements as $statement) {
                $plan = DB::select('EXPLAIN (ANALYZE, BUFFERS, SERIALIZE TEXT, TIMING OFF, FORMAT JSON) '.$statement['query'], $statement['bindings']);
                $details = json_decode($plan[0]->{'QUERY PLAN'}, true, flags: JSON_THROW_ON_ERROR)[0];
                $top = $details['Plan'];
                $serialization = $details['Serialization'];
                $scenarios[$name]['result_sets'][] = [
                    'sql' => $statement['query'],
                    'rows' => $top['Actual Rows'],
                    'output_kib' => $serialization['Output Volume'],
                    'shared_hits' => $top['Shared Hit Blocks'] + $serialization['Shared Hit Blocks'],
                    'shared_reads' => $top['Shared Read Blocks'] + $serialization['Shared Read Blocks'],
                ];
            }
        }

        $direct = [];
        foreach (['catalog', 'seo', 'unused'] as $name) {
            $id = $files[$name]->id;
            $expected = $name !== 'unused';
            $separate = static function () use ($references, $id): bool {
                foreach ($references as $table => $column) {
                    if (DB::table($table)->where($column, $id)->exists()) {
                        return true;
                    }
                }

                return false;
            };
            $combined = static function () use ($references, $id): bool {
                $union = null;
                foreach ($references as $table => $column) {
                    $branch = DB::table($table)->selectRaw('1')->where($column, $id);
                    $union = $union === null ? $branch : $union->unionAll($branch);
                }

                return DB::query()->fromSub($union, 'media_references')->exists();
            };
            $direct[$name] = [
                'separate' => measure($separate, $expected),
                'union_all' => measure($combined, $expected),
            ];
        }

        $result['scales'][] = [
            'fixture_banners' => $bannerCount,
            'fixture_pages' => $pageCount,
            'banner_payload' => DB::selectOne('SELECT count(*) AS rows, sum(octet_length(image_url)) AS text_bytes FROM banners WHERE image_url IS NOT NULL'),
            'page_payload' => DB::selectOne(<<<'SQL'
                SELECT count(*) AS rows, sum(octet_length(id::text) + coalesce(octet_length(blocks::text), 0)
                    + coalesce(octet_length(seo::text), 0) + coalesce(octet_length(intro::text), 0)
                    + coalesce(octet_length(site_layout::text), 0) + coalesce(octet_length(published_snapshot::text), 0)) AS text_bytes
                FROM pages
                SQL),
            'scenarios' => $scenarios,
            'direct_only' => $direct,
        ];
    } finally {
        DB::rollBack();
    }
}

echo json_encode($result, JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES).PHP_EOL;
