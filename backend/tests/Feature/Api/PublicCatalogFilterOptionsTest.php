<?php

namespace Tests\Feature\Api;

use App\Models\Attribute;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductAttributeValue;
use App\Models\ProductCollection;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class PublicCatalogFilterOptionsTest extends TestCase
{
    use RefreshDatabase;

    public function test_returns_equivalent_filter_options_and_navigation_without_selecting_cards(): void
    {
        $category = Category::factory()->create(['slug' => 'tiles']);
        $child = Category::factory()->create(['slug' => 'floor-tiles', 'parent_id' => $category->id]);
        $brand = Brand::factory()->create(['slug' => 'atlas']);
        $collection = ProductCollection::factory()->create(['slug' => 'stone', 'brand_id' => $brand->id]);
        $attribute = Attribute::factory()->create(['type' => 'select', 'slug' => 'razmer', 'is_filterable' => true, 'is_visible_on_product_page' => true]);
        $attribute->categories()->attach($category);
        $attribute->options()->create(['value' => '600x600', 'label' => '600×600']);
        $products = Product::factory()->count(26)->sequence(['price' => '100'], ['price' => '200'])->create([
            'category_id' => $child->id, 'brand_id' => $brand->id, 'collection_id' => $collection->id,
        ]);
        foreach ($products as $product) {
            ProductAttributeValue::query()->create(['product_id' => $product->id, 'attribute_id' => $attribute->id, 'value' => '600x600']);
        }
        Product::factory()->create(['category_id' => $child->id, 'brand_id' => $brand->id, 'price' => '1']);
        Product::factory()->create(['category_id' => $child->id, 'brand_id' => $brand->id, 'collection_id' => $collection->id, 'price' => '1', 'is_active' => false]);
        $scope = 'category=tiles&category_descendants=1&brand=atlas&collection_slug=stone';

        DB::enableQueryLog();
        try {
            $listing = $this->getJson('/api/v1/catalog?'.$scope.'&include_filters=1')->assertOk()->assertJsonCount(24, 'data');
            $listingQueries = DB::getQueryLog();
            DB::flushQueryLog();
            $options = $this->getJson('/api/v1/catalog/filter-options?'.$scope)->assertOk();
            $optionsQueries = DB::getQueryLog();
        } finally {
            DB::disableQueryLog();
            DB::flushQueryLog();
        }

        $options->assertExactJson([
            'filters' => $listing->json('filters'),
            'category_navigation' => $listing->json('category_navigation'),
        ])->assertJsonPath('category_navigation.total', 26)
            ->assertJsonPath('filters.price_range', ['min' => '100.00', 'max' => '200.00'])
            ->assertJsonPath('filters.attributes.0.options', [['value' => '600x600', 'label' => '600×600']]);

        $this->assertLessThan(count($listingQueries), count($optionsQueries));
        $this->assertLessThan(strlen((string) $listing->getContent()), strlen((string) $options->getContent()));
        $this->assertDoesNotMatchRegularExpression('/\b(limit\s+24|as "(?:canonical_path|robots)")/i', implode("\n", array_column($optionsQueries, 'query')));
    }

    public function test_validates_scope_and_returns_empty_navigation_for_unknown_brand(): void
    {
        $this->getJson('/api/v1/catalog/filter-options?brand=Atlas&category=bad_slug&category_descendants=yes')
            ->assertUnprocessable()->assertJsonValidationErrors(['brand', 'category', 'category_descendants'], 'error.details');
        $this->getJson('/api/v1/catalog/filter-options?collection_slug=stone')
            ->assertUnprocessable()->assertJsonValidationErrors('brand', 'error.details');
        $this->getJson('/api/v1/catalog/filter-options?brand=unknown')
            ->assertOk()->assertJsonPath('filters.price_range', null)
            ->assertJsonPath('category_navigation', ['brand' => null, 'total' => 0, 'categories' => []]);
    }
}
