<?php

namespace Tests\Feature\Api;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Page;
use App\Models\Product;
use App\Models\ProductCollection;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class SitemapTest extends TestCase
{
    use RefreshDatabase;

    public function test_sitemap_reads_all_public_sources_in_one_select_with_only_url_fields(): void
    {
        $category = Category::factory()->create(['slug' => 'tiles']);
        $brand = Brand::factory()->create(['slug' => 'atlas']);
        $collection = ProductCollection::factory()->for($brand)->create(['slug' => 'stone']);
        $product = Product::factory()->for($category)->for($brand)->create(['slug' => 'stone-tile']);
        $product->seoMetadata()->create(['canonical_path' => '/products/main-tile', 'robots' => 'noindex,nofollow']);
        $category->seoMetadata()->create(['robots' => 'index,nofollow']);
        $brand->seoMetadata()->create(['canonical_path' => '/brand/alternate']);
        Product::factory()->for($category)->for($brand)->count(27)->create();

        $hiddenCategory = Category::factory()->create(['slug' => 'hidden-category', 'is_active' => false]);
        $hiddenBrand = Brand::factory()->create(['slug' => 'hidden-brand', 'is_active' => false]);
        Product::factory()->for($hiddenCategory)->for($brand)->create(['slug' => 'hidden-category-product']);
        Product::factory()->for($category)->for($brand)->create(['slug' => 'hidden-product', 'is_active' => false]);
        ProductCollection::factory()->for($hiddenBrand)->create(['slug' => 'hidden-brand-collection']);
        ProductCollection::factory()->for($brand)->create(['slug' => 'hidden-collection', 'is_active' => false]);

        DB::connection()->enableQueryLog();
        try {
            $response = $this->getJson('/api/v1/seo/sitemap');
            $queries = DB::connection()->getQueryLog();
        } finally {
            DB::connection()->disableQueryLog();
            DB::connection()->flushQueryLog();
        }

        $response->assertOk()->assertHeaderContains('Cache-Control', 'no-store');
        self::assertCount(1, $queries);
        $entries = collect($response->json('data'))->groupBy('kind');
        self::assertCount(28, $entries['catalog']);
        self::assertSame([
            'kind' => 'catalog', 'slug' => 'stone-tile', 'canonical_path' => '/products/main-tile', 'robots' => 'noindex,nofollow',
        ], $entries['catalog']->firstWhere('slug', 'stone-tile'));
        self::assertSame([
            'kind' => 'categories', 'slug' => 'tiles', 'canonical_path' => null, 'robots' => 'index,nofollow',
        ], $entries['categories']->sole());
        self::assertSame([
            'kind' => 'brands', 'slug' => 'atlas', 'canonical_path' => '/brand/alternate', 'robots' => null,
        ], $entries['brands']->sole());
        self::assertSame([
            'kind' => 'collections', 'slug' => $collection->slug, 'brand_slug' => 'atlas',
        ], $entries['collections']->sole());
    }

    public function test_sitemap_reads_current_publication_and_uses_snapshot_indexability(): void
    {
        $page = Page::query()->create([
            'title' => 'Draft', 'slug' => 'sitemap-draft', 'body' => 'Draft', 'is_published' => false, 'is_indexable' => true,
        ]);
        $endpoint = '/api/v1/seo/sitemap';
        $this->getJson($endpoint)->assertOk()->assertJsonMissing(['slug' => 'sitemap-draft']);

        $page->update([
            'is_published' => true,
            'published_slug' => 'sitemap-published',
            'published_snapshot' => ['is_indexable' => false],
            'published_at' => '2026-12-10 09:00:00',
        ]);

        $this->getJson($endpoint)->assertOk()
            ->assertJsonFragment(['kind' => 'pages', 'slug' => 'sitemap-published', 'is_indexable' => false, 'published_at' => $page->published_at->toAtomString()])
            ->assertJsonMissing(['slug' => 'sitemap-draft']);

        $page->update(['published_snapshot' => ['title' => 'Legacy']]);
        $this->getJson($endpoint)->assertOk()
            ->assertJsonFragment(['slug' => 'sitemap-published', 'is_indexable' => true]);

        $page->update(['published_snapshot' => ['is_indexable' => 'false']]);
        $legacy = collect($this->getJson($endpoint)->assertOk()->json('data'))->firstWhere('slug', 'sitemap-published');
        self::assertTrue($legacy['is_indexable']);

        $page->update(['is_published' => false]);
        $this->getJson($endpoint)->assertOk()->assertJsonMissing(['slug' => 'sitemap-published']);
    }
}
