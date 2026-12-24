<?php

namespace Tests\Feature\Api;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Media;
use App\Models\Product;
use App\Models\ProductCollection;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class PublicCatalogPageTest extends TestCase
{
    use RefreshDatabase;

    public function test_optional_filters_preserve_the_page_contract_and_loaded_category_metadata(): void
    {
        $image = Media::query()->create([
            'kind' => 'image', 'disk' => 'public', 'path' => 'media/catalog.jpg', 'mime_type' => 'image/jpeg', 'size' => 1, 'title' => 'Каталог',
        ]);
        $category = Category::factory()->create(['slug' => 'tiles', 'image_id' => $image->id]);
        $category->seoMetadata()->create(['title' => 'Каталог плитки', 'og_image_media_id' => $image->id, 'robots' => 'index,follow']);
        $brand = Brand::factory()->create(['slug' => 'atlas', 'show_in_catalog_menu' => true]);
        $collection = ProductCollection::factory()->create(['slug' => 'stone', 'brand_id' => $brand->id]);
        $product = Product::factory()->create(['category_id' => $category->id, 'brand_id' => $brand->id, 'collection_id' => $collection->id]);
        $product->seoMetadata()->create(['canonical_path' => '/products/custom', 'robots' => 'noindex,follow']);
        $url = '/api/v1/catalog?category=tiles&brand=atlas&collection_slug=stone';
        $plain = $this->getJson($url)->assertOk()->assertJsonMissingPath('filters')
            ->assertJsonPath('data.0.id', $product->id)
            ->assertJsonPath('data.0.canonical_path', '/products/custom')
            ->assertJsonPath('data.0.robots', 'noindex,follow')
            ->assertJsonPath('meta.active_category', ['slug' => 'tiles', 'seo' => [
                'title' => 'Каталог плитки', 'description' => null, 'og_title' => null, 'og_description' => null,
                'canonical_path' => null, 'robots' => 'index,follow', 'og_image_url' => Storage::disk('public')->url($image->path),
            ]])->assertJsonPath('categories.0', [
                'id' => $category->id, 'name' => $category->name, 'slug' => 'tiles', 'description' => $category->description,
                'parent_id' => null, 'image_url' => Storage::disk('public')->url($image->path),
            ])->assertJsonPath('brand_navigation', [['id' => $brand->id, 'name' => $brand->name, 'slug' => 'atlas']]);

        foreach (['0', '1'] as $include) {
            $response = $this->getJson($url.'&include_filters='.$include)->assertOk();
            $body = $response->json();
            if ($include === '1') {
                $response->assertJsonStructure(['filters' => ['price_range', 'brands', 'collections', 'attributes']]);
                unset($body['filters']);
            } else {
                $response->assertJsonMissingPath('filters');
            }
            // Pagination URLs deliberately retain the original query string.
            $expected = $plain->json();
            unset($body['links'], $body['meta']['links'], $expected['links'], $expected['meta']['links']);
            $this->assertSame($expected, $body);
        }
    }

    #[DataProvider('scopes')]
    public function test_filter_options_match_the_listing_for_each_scope(string $scope): void
    {
        $parent = Category::factory()->create(['slug' => 'tiles']);
        $child = Category::factory()->create(['slug' => 'floor', 'parent_id' => $parent->id]);
        $brand = Brand::factory()->create(['slug' => 'atlas']);
        $collection = ProductCollection::factory()->create(['slug' => 'stone', 'brand_id' => $brand->id]);
        Product::factory()->create(['category_id' => $parent->id, 'brand_id' => null, 'price' => '10']);
        Product::factory()->create(['category_id' => $child->id, 'brand_id' => $brand->id, 'collection_id' => $collection->id, 'price' => '20']);
        $listing = $this->getJson('/api/v1/catalog?include_filters=1&'.$scope)->assertOk();
        $this->getJson('/api/v1/catalog/filter-options?'.$scope)->assertOk()->assertExactJson([
            'filters' => $listing->json('filters'), 'category_navigation' => $listing->json('category_navigation'),
        ]);
    }

    /** @return array<string, array{string}> */
    public static function scopes(): array
    {
        return [
            'global' => [''], 'category' => ['category=tiles'],
            'descendants' => ['category=tiles&category_descendants=1'], 'brand' => ['brand=atlas'],
            'collection' => ['brand=atlas&collection_slug=stone'], 'unknown brand' => ['brand=missing'],
            'unknown category' => ['category=missing'], 'unknown collection' => ['brand=atlas&collection_slug=missing'],
        ];
    }

    public function test_query_count_does_not_grow_with_the_number_of_cards(): void
    {
        $product = Product::factory()->create();
        $counts = [];
        foreach ([1, 24] as $count) {
            if ($count > 1) {
                Product::factory()->count($count - 1)->create(['category_id' => $product->category_id, 'brand_id' => $product->brand_id]);
            }
            DB::enableQueryLog();
            DB::flushQueryLog();
            try {
                $this->getJson('/api/v1/catalog?include_filters=1')->assertOk()->assertJsonCount($count, 'data');
                $counts[] = count(DB::getQueryLog());
            } finally {
                DB::disableQueryLog();
                DB::flushQueryLog();
            }
        }
        $this->assertSame($counts[0], $counts[1]);
    }
}
