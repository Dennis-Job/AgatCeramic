<?php

namespace Tests\Feature\Console;

use App\Models\Attribute;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductAttributeValue;
use App\Models\ProductCollection;
use App\Models\ProductGroup;
use App\Services\LegacyCollectionPreflight;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/** @phpstan-import-type Report from LegacyCollectionPreflight */
class LegacyCollectionPreflightTest extends TestCase
{
    use RefreshDatabase;

    public function test_legacy_group_axis_blocks_members_but_keeps_unrelated_candidates(): void
    {
        $category = Category::factory()->create();
        $brand = Brand::factory()->create();
        $member = $this->legacy($category, $brand, 'Аллея');
        $unrelated = $this->legacy($category, $brand, 'Дюна');
        $withoutValue = Product::factory()->create(['category_id' => $category->id, 'brand_id' => $brand->id]);
        $group = ProductGroup::factory()->create();
        $group->axes()->attach(Attribute::query()->where('slug', 'kollektsiya')->sole());
        $group->products()->attach([$member->id, $withoutValue->id]);

        $this->assertReadOnlyReport([
            'checked' => 2,
            'candidates' => [['product_id' => $unrelated->id, 'brand_id' => $brand->id,
                'category_id' => $category->id, 'name' => 'Дюна']],
            'issues' => [['group_id' => $group->id, 'reason' => 'legacy_group_axis'],
                ['product_id' => $member->id, 'reason' => 'legacy_group_axis']],
            'suggested_category_ids' => [$category->id],
            'ready_for_cutover' => false,
        ]);
    }

    #[DataProvider('legacyNames')]
    public function test_padded_names_are_reported_and_empty_values_are_ignored(?string $name, bool $ambiguous): void
    {
        $category = Category::factory()->create();
        $product = $this->legacy($category, Brand::factory()->create(), $name);

        $this->assertReadOnlyReport([
            'checked' => 1,
            'candidates' => [],
            'issues' => $ambiguous ? [['product_id' => $product->id, 'reason' => 'ambiguous_name']] : [],
            'suggested_category_ids' => [$category->id],
            'ready_for_cutover' => ! $ambiguous,
        ]);
    }

    /** @return array<string, array{?string, bool}> */
    public static function legacyNames(): array
    {
        return [
            'leading space' => [' Аллея', true],
            'trailing space' => ['Аллея ', true],
            'surrounding whitespace' => ["\tАллея\n", true],
            'only whitespace' => [" \t\n", false],
            'empty string' => ['', false],
            'null' => [null, false],
        ];
    }

    public function test_matching_assignment_is_already_ready_without_enabling_the_category(): void
    {
        $category = Category::factory()->create(['uses_collections' => false]);
        $brand = Brand::factory()->create();
        $product = $this->legacy($category, $brand, 'Аллея');
        $collection = ProductCollection::factory()->create(['brand_id' => $brand->id, 'name' => 'Аллея']);
        $product->update(['collection_id' => $collection->id]);

        $this->assertReadOnlyReport([
            'checked' => 1,
            'candidates' => [],
            'issues' => [],
            'suggested_category_ids' => [$category->id],
            'ready_for_cutover' => true,
        ]);
    }

    public function test_identical_legacy_names_are_eligible_within_and_across_brands(): void
    {
        $category = Category::factory()->create();
        $firstBrand = Brand::factory()->create();
        $secondBrand = Brand::factory()->create();
        $first = $this->legacy($category, $firstBrand, 'Аллея');
        $second = $this->legacy($category, $firstBrand, 'Аллея');
        $third = $this->legacy($category, $secondBrand, 'Аллея');

        $this->assertReadOnlyReport([
            'checked' => 3,
            'candidates' => [
                ['product_id' => $first->id, 'brand_id' => $firstBrand->id, 'category_id' => $category->id, 'name' => 'Аллея'],
                ['product_id' => $second->id, 'brand_id' => $firstBrand->id, 'category_id' => $category->id, 'name' => 'Аллея'],
                ['product_id' => $third->id, 'brand_id' => $secondBrand->id, 'category_id' => $category->id, 'name' => 'Аллея'],
            ],
            'issues' => [],
            'suggested_category_ids' => [$category->id],
            'ready_for_cutover' => false,
        ]);
    }

    #[DataProvider('existingNames')]
    public function test_existing_names_are_compared_only_within_the_same_brand(string $existingName, bool $sameBrand, bool $ambiguous): void
    {
        $category = Category::factory()->create();
        $brand = Brand::factory()->create();
        $product = $this->legacy($category, $brand, 'Аллея');
        ProductCollection::factory()->create([
            'brand_id' => $sameBrand ? $brand->id : Brand::factory()->create()->id,
            'name' => $existingName,
        ]);

        $this->assertReadOnlyReport([
            'checked' => 1,
            'candidates' => $ambiguous ? [] : [['product_id' => $product->id, 'brand_id' => $brand->id,
                'category_id' => $category->id, 'name' => 'Аллея']],
            'issues' => $ambiguous ? [['product_id' => $product->id, 'reason' => 'ambiguous_name']] : [],
            'suggested_category_ids' => [$category->id],
            'ready_for_cutover' => false,
        ]);
    }

    /** @return array<string, array{string, bool, bool}> */
    public static function existingNames(): array
    {
        return [
            'exact name in same brand' => ['Аллея', true, false],
            'different case in same brand' => ['АЛЛЕЯ', true, true],
            'padded name in same brand' => [' Аллея ', true, true],
            'different case in other brand' => ['АЛЛЕЯ', false, false],
        ];
    }

    public function test_scan_before_collection_schema_exists_keeps_legacy_data_and_reports_candidates(): void
    {
        $this->withoutCollectionSchema();
        $category = Category::factory()->create();
        $brand = Brand::factory()->create();
        $product = $this->legacy($category, $brand, 'Аллея');
        $this->assertFalse(Schema::hasTable('product_collections'));
        $this->assertFalse(Schema::hasColumn('products', 'collection_id'));
        $this->assertFalse(Schema::hasColumn('categories', 'uses_collections'));

        $this->assertReadOnlyReport([
            'checked' => 1,
            'candidates' => [['product_id' => $product->id, 'brand_id' => $brand->id,
                'category_id' => $category->id, 'name' => 'Аллея']],
            'issues' => [],
            'suggested_category_ids' => [$category->id],
            'ready_for_cutover' => false,
        ]);

        $this->assertFalse(Schema::hasTable('product_collections'));
        $this->assertFalse(Schema::hasColumn('products', 'collection_id'));
    }

    private function legacy(Category $category, Brand $brand, ?string $value): Product
    {
        $attribute = Attribute::query()->firstOrCreate(['slug' => 'kollektsiya'], ['name' => 'Коллекция', 'type' => 'string']);
        $category->attributes()->syncWithoutDetaching([$attribute->id]);
        $product = Product::factory()->create(['category_id' => $category->id, 'brand_id' => $brand->id, 'is_active' => false]);
        $row = ProductAttributeValue::query()->create(['product_id' => $product->id, 'attribute_id' => $attribute->id, 'value' => $value ?? '']);
        if ($value === null) {
            // JSON null is a valid legacy value; SQL NULL violates the column constraint.
            DB::table('product_attribute_values')->where('id', $row->id)->update(['value' => 'null']);
        }

        return $product;
    }

    private function withoutCollectionSchema(): void
    {
        // DDL is rolled back with the RefreshDatabase transaction on SQLite and PostgreSQL.
        Schema::table('seo_redirect_aliases', fn (Blueprint $table) => $table->dropForeign(['product_collection_id']));
        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE products DROP CONSTRAINT products_collection_requires_brand');
        }
        Schema::table('products', function (Blueprint $table): void {
            $table->dropForeign(DB::getDriverName() === 'pgsql' ? 'products_collection_brand_foreign' : ['collection_id', 'brand_id']);
            $table->dropForeign(['collection_id']);
            $table->dropIndex(['collection_id', 'brand_id']);
            $table->dropColumn('collection_id');
        });
        Schema::table('categories', fn (Blueprint $table) => $table->dropColumn('uses_collections'));
        Schema::drop('product_collections');
    }

    /** @param Report $expected */
    private function assertReadOnlyReport(array $expected): void
    {
        $before = $this->snapshot();
        $preflight = app(LegacyCollectionPreflight::class);

        $this->assertSame($expected, $preflight->scan());
        $this->assertSame($before, $this->snapshot());
        $this->assertSame($expected, $preflight->scan());
        $this->assertSame($before, $this->snapshot());
    }

    /** @return array<string, list<array<string, mixed>>> */
    private function snapshot(): array
    {
        $snapshot = [];
        foreach (['attributes', 'brands', 'categories', 'category_attribute', 'products',
            'product_attribute_values', 'product_collections', 'product_groups',
            'product_group_axes', 'product_group_members', 'audit_logs'] as $table) {
            if (! Schema::hasTable($table)) {
                continue;
            }
            $query = DB::table($table);
            $keys = match ($table) {
                'category_attribute' => ['category_id', 'attribute_id'],
                'product_group_axes' => ['product_group_id', 'attribute_id'],
                'product_group_members' => ['product_group_id', 'product_id'],
                default => ['id'],
            };
            foreach ($keys as $key) {
                $query->orderBy($key);
            }
            $snapshot[$table] = $query->get()->map(fn (object $row): array => (array) $row)->all();
        }

        return $snapshot;
    }
}
