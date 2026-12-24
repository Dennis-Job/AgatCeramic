<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductCollection;
use App\Models\SeoRedirectAlias;
use App\Models\User;
use App\Services\ProductManagementService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Validation\ValidationException;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\TestCase;

class ProductMutationBoundaryTest extends TestCase
{
    use RefreshDatabase;

    #[DataProvider('auditModes')]
    public function test_failed_creation_activation_restores_product_sku_and_category_prefix(bool $deferAudit): void
    {
        $actor = User::factory()->create();
        $category = Category::factory()->create();
        $counters = DB::table('catalog_counters')->orderBy('name')->pluck('next_value', 'name')->all();
        $attributes = ['category_id' => $category->id, 'name' => 'Tile', 'slug' => 'tile', 'unit' => 'piece', 'stock_quantity' => 1, 'is_active' => true];
        $service = app(ProductManagementService::class);

        try {
            $service->create($actor, $attributes, deferAudit: $deferAudit);
            $this->fail('Activation must reject a product without a price.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('is_active', $exception->errors());
        }

        $this->assertDatabaseCount('products', 0);
        $this->assertDatabaseCount('audit_logs', 0);
        $this->assertNull($category->refresh()->sku_prefix);
        $this->assertSame($counters, DB::table('catalog_counters')->orderBy('name')->pluck('next_value', 'name')->all());

        $product = $service->create($actor, [...$attributes, 'price' => '100.00']);
        $this->assertSame('1000001', $product->sku);
        $this->assertTrue($product->is_active);
        $this->assertDatabaseCount('audit_logs', 1);
        $this->assertSame('product.created', AuditLog::query()->sole()->action);
    }

    #[DataProvider('auditModes')]
    public function test_failed_update_activation_restores_fields_and_creates_no_history_or_audit(bool $deferAudit): void
    {
        $actor = User::factory()->create();
        $product = Product::factory()->create(['slug' => 'original', 'price' => '100.00', 'is_active' => true]);

        try {
            app(ProductManagementService::class)->update($actor, $product, [
                'slug' => 'rejected', 'price' => null, 'is_active' => true,
            ], deferAudit: $deferAudit);
            $this->fail('Activation must reject a product without a price.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('is_active', $exception->errors());
        }

        $this->assertSame('original', $product->refresh()->slug);
        $this->assertSame('100.00', $product->price);
        $this->assertTrue($product->is_active);
        $this->assertDatabaseCount('seo_redirect_aliases', 0);
        $this->assertDatabaseCount('audit_logs', 0);
    }

    public function test_late_audit_failure_rolls_back_the_product_and_already_written_slug_history(): void
    {
        $actor = User::factory()->create();
        $product = Product::factory()->create(['slug' => 'original', 'is_active' => true]);
        Event::listen('eloquent.creating: '.AuditLog::class, function (AuditLog $log) use ($product): void {
            if ($log->action === 'product.updated') {
                $this->assertSame($product->id, SeoRedirectAlias::query()->where('source_path', '/products/original')->sole()->product_id);
                throw new RuntimeException('Audit write failed.');
            }
        });

        try {
            app(ProductManagementService::class)->update($actor, $product, ['slug' => 'rejected']);
            $this->fail('The audit failure must abort the product update.');
        } catch (RuntimeException $exception) {
            $this->assertSame('Audit write failed.', $exception->getMessage());
        }

        $this->assertSame('original', $product->refresh()->slug);
        $this->assertDatabaseCount('seo_redirect_aliases', 0);
        $this->assertDatabaseCount('audit_logs', 0);
    }

    public function test_deferred_audit_keeps_sku_activation_and_slug_history(): void
    {
        $actor = User::factory()->create();
        $category = Category::factory()->create();
        $service = app(ProductManagementService::class);
        $product = $service->create($actor, [
            'category_id' => $category->id, 'name' => 'Tile', 'slug' => 'original',
            'unit' => 'piece', 'price' => '100.00', 'stock_quantity' => 1, 'is_active' => true,
        ], deferAudit: true);
        $product = $service->update($actor, $product, ['slug' => 'current'], deferAudit: true);

        $this->assertSame('1000001', $product->sku);
        $this->assertTrue($product->is_active);
        $this->assertSame('current', $product->slug);
        $this->assertSame($product->id, SeoRedirectAlias::query()->where('source_path', '/products/original')->sole()->product_id);
        $this->assertDatabaseCount('audit_logs', 0);
    }

    #[DataProvider('mutationKinds')]
    public function test_deferred_audit_does_not_skip_collection_validation(bool $create): void
    {
        $actor = User::factory()->create();
        $collection = ProductCollection::factory()->create();
        $category = Category::factory()->create(['uses_collections' => false]);
        $product = $create ? null : Product::factory()->create(['category_id' => $category->id, 'brand_id' => $collection->brand_id]);
        $attributes = [
            'category_id' => $category->id, 'brand_id' => $collection->brand_id, 'collection_id' => $collection->id,
            'name' => 'Tile', 'slug' => 'rejected', 'is_active' => false,
        ];
        $service = app(ProductManagementService::class);

        try {
            $product === null
                ? $service->create($actor, $attributes, deferAudit: true)
                : $service->update($actor, $product, $attributes, deferAudit: true);
            $this->fail('A category without collection support must reject the assignment.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('collection_id', $exception->errors());
        }

        $this->assertDatabaseMissing('products', ['slug' => 'rejected']);
        $this->assertDatabaseCount('products', $create ? 0 : 1);
        if ($product !== null) {
            $this->assertNull($product->refresh()->collection_id);
        }
        $this->assertDatabaseCount('audit_logs', 0);
    }

    /** @return array<string, array{bool}> */
    public static function auditModes(): array
    {
        return ['direct audit' => [false], 'deferred audit' => [true]];
    }

    /** @return array<string, array{bool}> */
    public static function mutationKinds(): array
    {
        return ['create' => [true], 'update' => [false]];
    }
}
