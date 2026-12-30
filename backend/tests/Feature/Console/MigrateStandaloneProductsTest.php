<?php

namespace Tests\Feature\Console;

use App\Models\Attribute;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductGroup;
use App\Models\ProductImage;
use App\Models\ProductVariant;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class MigrateStandaloneProductsTest extends TestCase
{
    use RefreshDatabase;

    public function test_preview_preserves_rows_files_and_active_orphans_and_reports_skipped_cards(): void
    {
        Storage::fake('public');
        $legacy = $this->legacy();
        $this->gallery($legacy);
        ProductVariant::factory()->for($legacy)->count(2)->create(['is_active' => false]);
        $populated = Product::factory()->create();
        ProductVariant::factory()->for($populated)->create();
        $orphan = $this->legacy();
        $before = $this->snapshot();
        $files = Storage::disk('public')->allFiles();

        $this->artisan('catalog:migrate-standalone-products')
            ->expectsOutput('DRY-RUN: 2 legacy product cards; 1 zero-variant cards will remain inactive.')
            ->expectsOutput("Product {$legacy->id}: 2 offers; no group (no distinguishing attributes)")
            ->expectsOutput("SKIP product {$populated->id}: standalone commercial fields are already populated.")
            ->assertSuccessful();

        self::assertSame($before, $this->snapshot());
        self::assertSame($files, Storage::disk('public')->allFiles());
        self::assertTrue($orphan->fresh()->is_active);
    }

    public function test_apply_preserves_mapping_commercial_values_attributes_galleries_axes_and_redirects(): void
    {
        Storage::fake('public');
        $legacy = $this->legacy(['name' => 'Legacy tile', 'slug' => 'legacy-tile']);
        $this->gallery($legacy);
        $color = Attribute::factory()->create();
        $size = Attribute::factory()->create(['type' => 'number']);
        $common = Attribute::factory()->create(['type' => 'text']);
        $legacy->attributeValues()->create(['attribute_id' => $common->id, 'value' => 'Common finish']);
        $legacy->attributeValues()->create(['attribute_id' => $color->id, 'value' => 'Base color']);
        Product::factory()->create(['slug' => 'legacy-tile-red']);
        $variants = [];
        foreach (['RED', 'BLUE'] as $index => $sku) {
            $variant = ProductVariant::factory()->for($legacy)->create([
                'name' => $sku, 'sku' => $sku, 'unit' => 'square_meter', 'price' => '123.45',
                'old_price' => '150.00', 'stock_quantity' => 7, 'is_active' => $index === 0,
            ]);
            $variant->attributeValues()->create(['attribute_id' => $color->id, 'value' => $sku]);
            $variant->attributeValues()->create(['attribute_id' => $size->id, 'value' => 30]);
            $variants[] = $variant;
        }
        $orphan = $this->legacy();

        $this->artisan('catalog:migrate-standalone-products', ['--apply' => true])
            ->expectsOutput('APPLY: 1 legacy product cards; 1 zero-variant cards will remain inactive.')
            ->expectsOutput("Product {$legacy->id}: 2 offers; group axes {$color->id},{$size->id}")
            ->expectsOutput("Product {$legacy->id}: cloned galleries require visual review.")
            ->assertSuccessful();

        $memberIds = [];
        foreach ($variants as $index => $variant) {
            $offer = Product::query()->findOrFail($variant->fresh()->standalone_product_id);
            $memberIds[] = $offer->id;
            if ($index === 0) {
                self::assertSame($legacy->id, $offer->id);
            }
            foreach (['sku', 'article_number', 'barcode', 'unit', 'price', 'old_price', 'stock_quantity'] as $field) {
                self::assertSame($variant->{$field}, $offer->{$field}, $field);
            }
            self::assertSame($index === 0, $offer->is_active);
            self::assertSame('Legacy tile — '.$variant->name, $offer->name);
            self::assertSame($legacy->category_id, $offer->category_id);
            self::assertSame($legacy->brand_id, $offer->brand_id);
            self::assertSame($legacy->description, $offer->description);
            self::assertSame($index === 0 ? 'legacy-tile-red-2' : 'legacy-tile-blue', $offer->slug);
            self::assertSame('Common finish', $offer->attributeValues()->where('attribute_id', $common->id)->sole()->value);
            self::assertSame($variant->sku, $offer->attributeValues()->where('attribute_id', $color->id)->sole()->value);
            $image = $offer->images()->sole();
            self::assertSame('source image', Storage::disk($image->disk)->get($image->path));
            self::assertSame('Tile image', $image->alt);
            self::assertTrue($image->is_primary);
        }
        $group = ProductGroup::query()->where('code', 'legacy-'.$legacy->id)->sole();
        self::assertSame('Legacy tile', $group->name);
        self::assertSame([$color->id, $size->id], $group->axes->modelKeys());
        self::assertSame([0, 1], $group->axes->map(fn (Attribute $axis) => $axis->pivot->sort_order)->all());
        self::assertEqualsCanonicalizing($memberIds, $group->products->modelKeys());
        self::assertFalse($orphan->fresh()->is_active);
        $this->assertDatabaseHas('seo_redirect_aliases', ['source_path' => '/products/legacy-tile', 'product_id' => $legacy->id]);

        $before = $this->snapshot();
        $files = Storage::disk('public')->allFiles();
        $this->artisan('catalog:migrate-standalone-products', ['--apply' => true])
            ->expectsOutput('APPLY: 0 legacy product cards; 1 zero-variant cards will remain inactive.')
            ->assertSuccessful();
        self::assertSame($before, $this->snapshot());
        self::assertSame($files, Storage::disk('public')->allFiles());
    }

    /** @param list<array<int, string>> $values */
    #[DataProvider('ungroupableVariants')]
    public function test_ungroupable_offers_are_still_converted(string $type, array $values, string $reason): void
    {
        $legacy = $this->legacy(['is_active' => false]);
        $axis = Attribute::factory()->create(['type' => $type]);
        foreach ($values as $attributes) {
            $variant = ProductVariant::factory()->for($legacy)->create();
            foreach ($attributes as $value) {
                $variant->attributeValues()->create(['attribute_id' => $axis->id, 'value' => $value]);
            }
        }
        $count = count($values);

        $this->artisan('catalog:migrate-standalone-products', ['--apply' => true])
            ->expectsOutput("Product {$legacy->id}: {$count} offers; no group ({$reason})")
            ->assertSuccessful();

        self::assertSame($count, Product::query()->count());
        self::assertSame($count, ProductVariant::query()->whereNotNull('standalone_product_id')->count());
        self::assertSame(0, ProductGroup::query()->count());
        self::assertSame(0, Product::query()->where('is_active', true)->count());
        self::assertSame(0, DB::table('seo_redirect_aliases')->count());
    }

    /** @return array<string, array{string, list<array<int, string>>, string}> */
    public static function ungroupableVariants(): array
    {
        return [
            'single offer' => ['string', [['red']], 'fewer than two variants'],
            'no values' => ['string', [[], []], 'no distinguishing attributes'],
            'text axis' => ['text', [['red'], ['blue']], 'unsupported or missing axis'],
            'multiselect axis' => ['multiselect', [['red'], ['blue']], 'unsupported or missing axis'],
            'incomplete tuple' => ['string', [['red'], []], 'incomplete axis values'],
            'duplicate tuple' => ['string', [['red'], ['red']], 'duplicate axis tuple'],
        ];
    }

    public function test_missing_required_values_warn_and_keep_offer_inactive(): void
    {
        $legacy = $this->legacy();
        $axis = Attribute::factory()->create();
        $legacy->category->attributes()->attach($axis->id, ['is_required' => true]);
        ProductVariant::factory()->for($legacy)->create(['is_active' => true]);

        $this->artisan('catalog:migrate-standalone-products', ['--apply' => true])
            ->expectsOutput("Product {$legacy->id} remains inactive because required standalone data is incomplete.")
            ->assertSuccessful();

        self::assertFalse($legacy->fresh()->is_active);
        self::assertSame($legacy->id, ProductVariant::query()->sole()->standalone_product_id);
    }

    public function test_finalize_requires_apply_and_refuses_unconverted_rows_then_can_be_repeated(): void
    {
        $legacy = $this->legacy();
        ProductVariant::factory()->for($legacy)->create();
        $before = $this->snapshot();

        $this->artisan('catalog:migrate-standalone-products', ['--finalize' => true])
            ->expectsOutput('--finalize requires --apply.')->assertFailed();
        $this->artisan('catalog:migrate-standalone-products', ['--apply' => true, '--finalize' => true])
            ->expectsOutput('Refusing finalization: 1 legacy variants are not converted.')->assertFailed();
        self::assertSame($before, $this->snapshot());

        $this->artisan('catalog:migrate-standalone-products', ['--apply' => true])->assertSuccessful();
        $this->artisan('catalog:migrate-standalone-products', ['--apply' => true, '--finalize' => true])
            ->expectsOutput('Removed 1 verified converted legacy variant rows. Legacy tables remain for a later schema cleanup migration.')
            ->assertSuccessful();
        $after = $this->snapshot();
        $this->artisan('catalog:migrate-standalone-products', ['--apply' => true, '--finalize' => true])
            ->expectsOutput('Removed 0 verified converted legacy variant rows. Legacy tables remain for a later schema cleanup migration.')
            ->assertSuccessful();
        self::assertSame($after, $this->snapshot());
        self::assertSame(1, Product::query()->count());
    }

    public function test_late_database_failure_rolls_back_mappings_groups_redirects_and_only_its_copies_then_retries(): void
    {
        Storage::fake('public');
        $committed = $this->legacy(['slug' => 'committed']);
        $this->gallery($committed);
        ProductVariant::factory()->for($committed)->count(2)->create();
        $this->artisan('catalog:migrate-standalone-products', ['--apply' => true])->assertSuccessful();

        $legacy = $this->legacy(['slug' => 'retry-tile']);
        $this->gallery($legacy);
        $axis = Attribute::factory()->create();
        foreach (['red', 'blue'] as $value) {
            $variant = ProductVariant::factory()->for($legacy)->create();
            $variant->attributeValues()->create(['attribute_id' => $axis->id, 'value' => $value]);
        }
        $before = $this->snapshot();
        $files = Storage::disk('public')->allFiles();
        $dispatcher = ProductGroup::getEventDispatcher();
        ProductGroup::setEventDispatcher(clone $dispatcher);
        ProductGroup::creating(function (ProductGroup $group): void {
            // Force a real DB constraint failure after offers, file copies, mapping and redirect writes.
            $group->name = null;
        });
        try {
            $this->artisan('catalog:migrate-standalone-products', ['--apply' => true])->run();
            self::fail('Expected group insertion to fail.');
        } catch (QueryException $exception) {
            self::assertStringContainsString('product_groups', $exception->getMessage());
            self::assertSame($before, $this->snapshot());
            self::assertSame($files, Storage::disk('public')->allFiles());
        } finally {
            ProductGroup::setEventDispatcher($dispatcher);
        }

        $this->artisan('catalog:migrate-standalone-products', ['--apply' => true])->assertSuccessful();
        self::assertSame(4, Product::query()->count());
        self::assertSame(4, ProductVariant::query()->whereNotNull('standalone_product_id')->count());
        self::assertSame(4, count(Storage::disk('public')->allFiles()));
        $this->assertDatabaseHas('product_groups', ['code' => 'legacy-'.$legacy->id]);
        $this->assertDatabaseHas('seo_redirect_aliases', ['source_path' => '/products/retry-tile', 'product_id' => $legacy->id]);
    }

    public function test_late_file_failure_preserves_source_and_unrelated_files_and_allows_retry(): void
    {
        Storage::fake('public');
        $legacy = $this->legacy();
        $this->gallery($legacy);
        $missingPath = "product-images/{$legacy->id}/missing.jpg";
        ProductImage::query()->create([
            'product_id' => $legacy->id, 'disk' => 'public', 'path' => $missingPath,
            'mime_type' => 'image/jpeg', 'size' => 5, 'is_primary' => false,
        ]);
        Storage::disk('public')->put('unrelated/keep.jpg', 'keep');
        ProductVariant::factory()->for($legacy)->count(2)->create();
        $before = $this->snapshot();
        $files = Storage::disk('public')->allFiles();

        try {
            $this->artisan('catalog:migrate-standalone-products', ['--apply' => true])->run();
            self::fail('Expected the missing second image to fail conversion.');
        } catch (\RuntimeException $exception) {
            self::assertStringContainsString('Unable to clone '.$missingPath, $exception->getMessage());
            self::assertSame($before, $this->snapshot());
            self::assertSame($files, Storage::disk('public')->allFiles());
        }

        Storage::disk('public')->put($missingPath, 'restored image');
        $this->artisan('catalog:migrate-standalone-products', ['--apply' => true])->assertSuccessful();
        self::assertSame(2, Product::query()->count());
        self::assertSame(4, ProductImage::query()->count());
        self::assertSame(5, count(Storage::disk('public')->allFiles()));
    }

    public function test_failure_of_second_card_preserves_first_card_in_the_same_run(): void
    {
        Storage::fake('public');
        $first = $this->legacy(['slug' => 'first-card']);
        $second = $this->legacy(['slug' => 'second-card']);
        $axis = Attribute::factory()->create();
        foreach ([$first, $second] as $legacy) {
            $this->gallery($legacy);
            foreach (['red', 'blue'] as $value) {
                $variant = ProductVariant::factory()->for($legacy)->create();
                $variant->attributeValues()->create(['attribute_id' => $axis->id, 'value' => $value]);
            }
        }
        $secondBefore = $second->fresh()->getAttributes();
        $orphan = $this->legacy();
        $dispatcher = ProductGroup::getEventDispatcher();
        ProductGroup::setEventDispatcher(clone $dispatcher);
        ProductGroup::creating(function (ProductGroup $group) use ($second): void {
            if ($group->code === 'legacy-'.$second->id) {
                $group->name = null;
            }
        });

        try {
            $this->artisan('catalog:migrate-standalone-products', ['--apply' => true])->run();
            self::fail('Expected the second card to fail.');
        } catch (QueryException $exception) {
            self::assertStringContainsString('product_groups', $exception->getMessage());
        } finally {
            ProductGroup::setEventDispatcher($dispatcher);
        }

        self::assertSame($secondBefore, $second->fresh()->getAttributes());
        self::assertSame(4, Product::query()->count());
        self::assertSame(2, $first->variants()->whereNotNull('standalone_product_id')->count());
        self::assertSame(2, $second->variants()->whereNull('standalone_product_id')->count());
        $group = ProductGroup::query()->sole();
        self::assertSame('legacy-'.$first->id, $group->code);
        self::assertCount(2, $group->products);
        $this->assertDatabaseHas('seo_redirect_aliases', ['source_path' => '/products/first-card', 'product_id' => $first->id]);
        $this->assertDatabaseMissing('seo_redirect_aliases', ['source_path' => '/products/second-card']);
        self::assertSame(3, ProductImage::query()->count());
        self::assertSame(3, count(Storage::disk('public')->allFiles()));
        self::assertTrue($orphan->fresh()->is_active);
    }

    /** @param array<string, mixed> $overrides */
    private function legacy(array $overrides = []): Product
    {
        return Product::factory()->create([
            'category_id' => Category::factory()->create(['is_active' => true])->id,
            'sku' => null, 'article_number' => null, 'barcode' => null, 'unit' => null,
            'price' => null, 'old_price' => null, 'stock_quantity' => null, 'is_active' => true,
            ...$overrides,
        ]);
    }

    private function gallery(Product $product): void
    {
        $path = "product-images/{$product->id}/source.jpg";
        Storage::disk('public')->put($path, 'source image');
        $product->images()->create([
            'disk' => 'public', 'path' => $path, 'mime_type' => 'image/jpeg',
            'size' => 12, 'alt' => 'Tile image', 'is_primary' => true, 'sort_order' => 0,
        ]);
    }

    /** @return array<string, list<array<string, mixed>>> */
    private function snapshot(): array
    {
        $snapshot = [];
        foreach (['products', 'product_variants', 'product_attribute_values', 'product_variant_attribute_values',
            'product_images', 'product_groups', 'product_group_axes', 'product_group_members',
            'seo_redirect_aliases', 'audit_logs'] as $table) {
            $query = DB::table($table);
            if ($table === 'product_group_axes') {
                $query->orderBy('product_group_id')->orderBy('attribute_id');
            } elseif ($table === 'product_group_members') {
                $query->orderBy('product_group_id')->orderBy('product_id');
            } else {
                $query->orderBy('id');
            }
            $snapshot[$table] = $query->get()->map(fn (object $row): array => (array) $row)->all();
        }

        return $snapshot;
    }
}
