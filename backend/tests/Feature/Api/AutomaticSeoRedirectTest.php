<?php

namespace Tests\Feature\Api;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductCollection;
use App\Models\ProductVariant;
use App\Models\Role;
use App\Models\Slider;
use App\Models\User;
use App\Services\ProductImportService;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class AutomaticSeoRedirectTest extends TestCase
{
    use RefreshDatabase;

    public function test_product_renames_resolve_directly_to_the_current_slug(): void
    {
        $product = Product::factory()->create(['slug' => 'original-tile']);
        $this->actingAs($this->actor('catalog-manager'));

        $this->patchJson("/api/v1/admin/products/{$product->id}", ['slug' => 'intermediate-tile'])->assertOk();
        $this->patchJson("/api/v1/admin/products/{$product->id}", ['slug' => 'current-tile'])->assertOk();
        $this->redirect('/products/original-tile')->assertOk()->assertJsonPath('data.target_path', '/products/current-tile');
        $this->redirect('/products/intermediate-tile')->assertOk()->assertJsonPath('data.target_path', '/products/current-tile');

        $this->patchJson("/api/v1/admin/products/{$product->id}", ['slug' => 'original-tile'])->assertOk();
        $this->redirect('/products/original-tile')->assertNotFound();
        $this->redirect('/products/current-tile')->assertOk()->assertJsonPath('data.target_path', '/products/original-tile');
    }

    public function test_product_slug_hidden_by_an_inactive_category_creates_no_alias(): void
    {
        $category = Category::factory()->create(['is_active' => false]);
        $product = Product::factory()->for($category)->create(['slug' => 'hidden-tile']);
        $this->actingAs($this->actor('catalog-manager'));

        $this->patchJson("/api/v1/admin/products/{$product->id}", ['slug' => 'new-tile'])->assertOk();
        $this->patchJson("/api/v1/admin/categories/{$category->id}", ['is_active' => true])->assertOk();
        $this->getJson('/api/v1/products/new-tile')->assertOk();
        $this->redirect('/products/hidden-tile')->assertNotFound();
    }

    public function test_import_records_public_slug_before_temporary_deactivation_for_category_change(): void
    {
        $product = Product::factory()->create(['slug' => 'sheet-old', 'unit' => 'piece', 'price' => '100.00']);
        $category = Category::factory()->create();
        $actor = $this->actor('catalog-manager');

        $result = DB::transaction(fn () => app(ProductImportService::class)->applyPreparedRow($actor, $product->id, [
            'category_id' => $category->id,
            'brand_id' => null,
            'name' => 'Imported tile',
            'slug' => 'sheet-current',
            'description' => null,
            'article_number' => null,
            'barcode' => null,
            'unit' => 'piece',
            'price' => '100.00',
            'old_price' => null,
            'stock_quantity' => 3,
            'is_active' => true,
            'is_on_sale' => false,
        ], []));

        self::assertSame('updated', $result);
        $this->redirect('/products/sheet-old')->assertOk()->assertJsonPath('data.target_path', '/products/sheet-current');
    }

    public function test_legacy_variant_conversion_preserves_the_original_public_product_slug(): void
    {
        $product = Product::factory()->create(['slug' => 'legacy-tile', 'sku' => null]);
        ProductVariant::factory()->for($product)->create(['sku' => 'OFFER-17']);

        $this->artisan('catalog:migrate-standalone-products', ['--apply' => true])->assertSuccessful();

        $this->redirect('/products/legacy-tile')->assertOk()->assertJsonPath('data.target_path', '/products/legacy-tile-offer-17');
    }

    public function test_category_alias_becomes_unavailable_when_its_target_is_deactivated(): void
    {
        $category = Category::factory()->create(['slug' => 'old-category']);
        $this->actingAs($this->actor('catalog-manager'));

        $this->patchJson("/api/v1/admin/categories/{$category->id}", ['slug' => 'new-category'])->assertOk();
        $this->redirect('/category/old-category')->assertOk()->assertJsonPath('data.target_path', '/category/new-category');

        $this->patchJson("/api/v1/admin/categories/{$category->id}", ['is_active' => false])->assertOk();
        $this->redirect('/category/old-category')->assertNotFound();
    }

    public function test_brand_rename_records_the_brand_and_its_public_collection_addresses(): void
    {
        $brand = Brand::factory()->create(['slug' => 'original-brand']);
        ProductCollection::factory()->for($brand)->create(['slug' => 'public-collection']);
        $hidden = ProductCollection::factory()->for($brand)->create(['slug' => 'hidden-collection', 'is_active' => false]);
        $this->actingAs($this->actor('catalog-manager'));

        $this->patchJson("/api/v1/admin/brands/{$brand->id}", ['slug' => 'current-brand'])->assertOk();
        $this->redirect('/brand/original-brand')->assertOk()->assertJsonPath('data.target_path', '/brand/current-brand');
        $this->redirect('/collection/original-brand/public-collection')->assertOk()
            ->assertJsonPath('data.target_path', '/collection/current-brand/public-collection');

        $this->patchJson("/api/v1/admin/collections/{$hidden->id}", ['is_active' => true])->assertOk();
        $this->redirect('/collection/original-brand/hidden-collection')->assertNotFound();
    }

    public function test_collection_rename_and_brand_move_resolve_to_the_current_pair(): void
    {
        $oldBrand = Brand::factory()->create(['slug' => 'old-brand']);
        $newBrand = Brand::factory()->create(['slug' => 'new-brand']);
        $collection = ProductCollection::factory()->for($oldBrand)->create(['slug' => 'old-collection']);
        $this->actingAs($this->actor('catalog-manager'));

        $this->patchJson("/api/v1/admin/collections/{$collection->id}", ['slug' => 'new-collection'])->assertOk();
        $this->patchJson("/api/v1/admin/collections/{$collection->id}", ['brand_id' => $newBrand->id])->assertOk();

        foreach (['old-collection', 'new-collection'] as $slug) {
            $this->redirect("/collection/old-brand/{$slug}")->assertOk()
                ->assertJsonPath('data.target_path', '/collection/new-brand/new-collection');
        }
    }

    public function test_only_published_page_slugs_enter_history_even_after_unpublishing(): void
    {
        $this->actingAs($this->actor('content-manager'));
        $id = $this->postJson('/api/v1/admin/pages', ['title' => 'Page', 'slug' => 'draft-address', 'body' => 'Page body'])
            ->assertCreated()->json('data.id');

        $this->patchJson("/api/v1/admin/pages/{$id}", ['slug' => 'first-published-address'])->assertOk();
        $this->postJson("/api/v1/admin/pages/{$id}/publish")->assertOk();
        $this->redirect('/draft-address')->assertNotFound();

        $this->patchJson("/api/v1/admin/pages/{$id}", ['slug' => 'current-published-address'])->assertOk();
        $this->getJson('/api/v1/pages/first-published-address')->assertOk();
        $this->getJson('/api/v1/pages/current-published-address')->assertNotFound();
        $this->redirect('/first-published-address')->assertNotFound();

        $this->patchJson("/api/v1/admin/pages/{$id}", ['is_published' => false])->assertOk();
        $this->postJson("/api/v1/admin/pages/{$id}/publish")->assertOk();
        $this->redirect('/first-published-address')->assertOk()->assertJsonPath('data.target_path', '/current-published-address');
    }

    public function test_published_slider_renames_preserve_the_public_api_address(): void
    {
        $slider = Slider::query()->create(['name' => 'Slider', 'slug' => 'first-slider', 'is_published' => true]);
        $this->actingAs($this->actor('content-manager'));

        $this->patchJson("/api/v1/admin/sliders/{$slider->id}", ['slug' => 'current-slider'])->assertOk();
        $this->getJson('/api/v1/sliders/first-slider')->assertStatus(301)->assertRedirect('/api/v1/sliders/current-slider');

        $this->patchJson("/api/v1/admin/sliders/{$slider->id}", ['is_published' => false])->assertOk();
        $this->getJson('/api/v1/sliders/first-slider')->assertNotFound();
    }

    public function test_slider_api_namespace_does_not_hide_a_storefront_page_named_sliders(): void
    {
        $this->actingAs($this->actor('content-manager'));
        $id = $this->postJson('/api/v1/admin/pages', ['title' => 'Sliders', 'slug' => 'sliders', 'body' => 'Page body'])
            ->assertCreated()->json('data.id');
        $this->postJson("/api/v1/admin/pages/{$id}/publish")->assertOk();
        $this->patchJson("/api/v1/admin/pages/{$id}", ['slug' => 'our-sliders'])->assertOk();
        $this->postJson("/api/v1/admin/pages/{$id}/publish")->assertOk();

        $this->redirect('/sliders')->assertOk()->assertJsonPath('data.target_path', '/our-sliders');
    }

    private function actor(string $role): User
    {
        $this->seed([RoleSeeder::class, PermissionSeeder::class]);
        $actor = User::factory()->create();
        $actor->roles()->attach(Role::query()->where('slug', $role)->sole());

        return $actor;
    }

    /** @return TestResponse<JsonResponse> */
    private function redirect(string $source): TestResponse
    {
        return $this->getJson('/api/v1/seo/redirect?'.http_build_query(['path' => $source]));
    }
}
