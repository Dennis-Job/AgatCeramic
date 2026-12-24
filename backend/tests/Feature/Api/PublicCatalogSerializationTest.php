<?php

namespace Tests\Feature\Api;

use App\Http\Resources\PublicCatalogCollection;
use App\Http\Resources\PublicCatalogContextResource;
use App\Models\Attribute;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Media;
use App\Models\Product;
use App\Models\ProductAttributeValue;
use App\Queries\PublicCatalogPageQuery;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class PublicCatalogSerializationTest extends TestCase
{
    use RefreshDatabase;

    #[DataProvider('filterModes')]
    public function test_entire_prepared_page_serializes_without_queries(bool $includeFilters): void
    {
        $category = $this->catalog();
        $page = app(PublicCatalogPageQuery::class)->page(['category' => $category->slug, 'include_filters' => $includeFilters]);
        $payload = $this->serializeWithoutQueries(new PublicCatalogCollection($page));

        $this->assertCount(3, $payload['data']);
        $this->assertSame(['30×30 мм', '30×30 мм', '30×30 мм'], array_column($payload['data'], 'size'));
        $this->assertSame('Atlas', $payload['data'][0]['brand']['name']);
        $this->assertSame(Storage::disk('public')->url('products/card.jpg'), $payload['data'][0]['image_url']);
        $this->assertSame(Storage::disk('public')->url('media/cover.jpg'), $payload['categories'][0]['image_url']);
        $this->assertSame('Плитка', $payload['meta']['active_category']['seo']['title']);
        $this->assertSame(Storage::disk('public')->url('media/cover.jpg'), $payload['meta']['active_category']['seo']['og_image_url']);
        $this->assertSame($includeFilters, array_key_exists('filters', $payload));
        $this->assertSame(3, $payload['category_navigation']['total']);
    }

    public function test_prepared_filter_options_serialize_without_queries_or_data_wrapper(): void
    {
        $category = $this->catalog();
        $context = app(PublicCatalogPageQuery::class)->filterOptions(['category' => $category->slug]);
        $payload = $this->serializeWithoutQueries(new PublicCatalogContextResource($context));

        $this->assertEqualsCanonicalizing(['filters', 'category_navigation'], array_keys($payload));
        $this->assertSame(3, $payload['category_navigation']['total']);
        $this->assertSame([['value' => 'small', 'label' => '30×30']], $payload['filters']['attributes'][0]['options']);
    }

    /** @return array<string, array{bool}> */
    public static function filterModes(): array
    {
        return ['with filters' => [true], 'without filters' => [false]];
    }

    private function catalog(): Category
    {
        $image = Media::query()->create([
            'kind' => 'image', 'disk' => 'public', 'path' => 'media/cover.jpg', 'mime_type' => 'image/jpeg', 'size' => 1, 'title' => 'Плитка',
        ]);
        $category = Category::factory()->create(['image_id' => $image->id]);
        $category->seoMetadata()->create(['title' => 'Плитка', 'og_image_media_id' => $image->id]);
        $brand = Brand::factory()->create(['name' => 'Atlas', 'show_in_catalog_menu' => true]);
        $size = Attribute::factory()->create(['slug' => 'razmer', 'type' => 'select', 'unit' => 'мм', 'is_filterable' => true, 'is_visible_on_product_page' => true]);
        $size->categories()->attach($category);
        $size->options()->create(['value' => 'small', 'label' => '30×30']);
        $products = Product::factory()->count(3)->create(['name' => 'Card', 'category_id' => $category->id, 'brand_id' => $brand->id]);
        foreach ($products as $index => $product) {
            $product->images()->create([
                'disk' => 'public', 'path' => $index === 0 ? 'products/card.jpg' : 'products/card-'.$index.'.jpg',
                'mime_type' => 'image/jpeg', 'size' => 1, 'is_primary' => true,
            ]);
            ProductAttributeValue::query()->create(['product_id' => $product->id, 'attribute_id' => $size->id, 'value' => 'small']);
        }

        return $category;
    }

    /** @return array<string, mixed> */
    private function serializeWithoutQueries(JsonResource $resource): array
    {
        DB::enableQueryLog();
        DB::flushQueryLog();
        try {
            $payload = $resource->response()->getData(true);
            $this->assertSame([], DB::getQueryLog());

            return $payload;
        } finally {
            DB::disableQueryLog();
            DB::flushQueryLog();
        }
    }
}
