<?php

namespace Tests\Feature\Services;

use App\Models\Attribute;
use App\Models\AuditLog;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductGroup;
use App\Models\User;
use App\Services\ProductGroupManagementService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Validation\ValidationException;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\TestCase;

class ProductGroupCompositionTest extends TestCase
{
    use RefreshDatabase;

    #[DataProvider('invalidCompositions')]
    public function test_invalid_replacement_preserves_composition_and_audit(string $case, string $field, bool $bulk): void
    {
        [$actor, $group, $axis, $individual, $shared, $products] = $this->fixtures();
        $payload = $this->payload($group, $axis, $individual, $products);
        $payload['name'] = 'Rejected rename';
        switch ($case) {
            case 'minimum': $payload['product_ids'] = [$products[0]->id];
                break;
            case 'missing-product': $payload['product_ids'][] = $products[2]->id + 1000;
                break;
            case 'occupied':
                $other = ProductGroup::factory()->create();
                $other->products()->attach($products[2]);
                $payload['product_ids'][] = $products[2]->id;
                break;
            case 'brand': $products[1]->update(['brand_id' => Brand::factory()->create()->id]);
                break;
            case 'category': $products[1]->update(['category_id' => Category::factory()->create()->id]);
                break;
            case 'missing-axis': $payload['axis_attribute_ids'] = [$axis->id + 1000];
                break;
            case 'unassigned-axis': $payload['axis_attribute_ids'] = [Attribute::factory()->create(['type' => 'string'])->id];
                break;
            case 'text-axis': $axis->update(['type' => 'text']);
                break;
            case 'multiselect-axis': $axis->update(['type' => 'multiselect']);
                break;
            case 'reserved-axis': $axis->update(['slug' => 'kollektsiya']);
                break;
            case 'duplicate-axis': $payload['axis_attribute_ids'] = [$axis->id, $axis->id];
                break;
            case 'missing-value': $products[1]->attributeValues()->where('attribute_id', $axis->id)->delete();
                break;
            case 'overlap': $payload['individual_attribute_ids'] = [$axis->id];
                break;
            case 'duplicate-individual': $payload['individual_attribute_ids'] = [$individual->id, $individual->id];
                break;
            case 'unassigned-individual': $payload['individual_attribute_ids'] = [Attribute::factory()->create()->id];
                break;
            case 'individual-limit':
                $ids = Attribute::factory()->count(21)->create()->modelKeys();
                $group->products->firstOrFail()->category->attributes()->attach($ids);
                $payload['individual_attribute_ids'] = $ids;
                break;
            case 'shared-mismatch': $products[1]->attributeValues()->where('attribute_id', $shared->id)->update(['value' => json_encode('other')]);
                break;
        }
        $before = $this->composition($group);
        try {
            $this->replace($actor, $group, $payload, $bulk);
            $this->fail('Expected composition validation failure.');
        } catch (ValidationException $exception) {
            $this->assertSame([$field], array_keys($exception->errors()));
        }
        $this->assertSame($before, $this->composition($group));
        $this->assertDatabaseCount('audit_logs', 0);
        if ($case === 'occupied') {
            $this->assertDatabaseHas('product_group_members', ['product_id' => $products[2]->id, 'product_group_id' => $other->id]);
        }
    }

    public static function invalidCompositions(): iterable
    {
        $cases = [
            'minimum' => 'product_ids', 'missing-product' => 'product_ids', 'occupied' => 'product_ids',
            'brand' => 'product_ids', 'category' => 'product_ids', 'missing-axis' => 'axis_attribute_ids',
            'unassigned-axis' => 'axis_attribute_ids', 'text-axis' => 'axis_attribute_ids',
            'multiselect-axis' => 'axis_attribute_ids', 'reserved-axis' => 'axis_attribute_ids',
            'duplicate-axis' => 'axis_attribute_ids', 'individual-limit' => 'individual_attribute_ids',
            'missing-value' => 'product_ids', 'overlap' => 'individual_attribute_ids',
            'duplicate-individual' => 'individual_attribute_ids', 'unassigned-individual' => 'individual_attribute_ids',
            'shared-mismatch' => 'product_ids',
        ];
        foreach ($cases as $case => $field) {
            yield "$case manual" => [$case, $field, false];
            yield "$case bulk" => [$case, $field, true];
        }
    }

    public function test_reordered_axes_keep_order_and_identical_variants_are_allowed(): void
    {
        [$actor, $group, $axis, $individual, $shared, $products] = $this->fixtures();
        $payload = $this->payload($group, $axis, $individual, $products);
        $payload['axis_attribute_ids'] = [$shared->id, $axis->id];
        $payload['individual_attribute_ids'] = [];
        $payload['product_ids'] = [$products[1]->id, $products[0]->id];
        $saved = app(ProductGroupManagementService::class)->update($actor, $group, $payload);
        $this->assertSame([$shared->id, $axis->id], $saved->axes->modelKeys());
        // Membership has no explicit sort order; axes and individual roles do.
        $this->assertEqualsCanonicalizing([$products[0]->id, $products[1]->id], $saved->products->modelKeys());
        $this->assertSame([], $saved->individualAttributes->modelKeys());
        $audit = AuditLog::query()->where('action', 'product-group.updated')->sole();
        $this->assertSame([$shared->id, $axis->id], $audit->metadata['changes']['axis_ids']['after']);
    }

    public function test_individual_role_order_is_preserved_in_manual_and_bulk_updates(): void
    {
        [$actor, $group, $axis, $individual, $shared, $products] = $this->fixtures();
        $extra = Attribute::factory()->create(['type' => 'multiselect']);
        $products[0]->category->attributes()->attach($extra);
        $payload = $this->payload($group, $axis, $individual, $products);
        foreach ([false, true] as $bulk) {
            $payload['individual_attribute_ids'] = $bulk ? [$individual->id, $extra->id] : [$extra->id, $individual->id];
            $this->replace($actor, $group, $payload, $bulk);
            $this->assertSame($payload['individual_attribute_ids'], $group->fresh()->individualAttributes->modelKeys());
        }
    }

    #[DataProvider('sharedValues')]
    public function test_shared_values_keep_existing_json_comparison(mixed $first, mixed $second, bool $equal): void
    {
        [$actor, $group, $axis, $individual, $shared, $products] = $this->fixtures();
        foreach ([$first, $second] as $index => $value) {
            $products[$index]->attributeValues()->where('attribute_id', $shared->id)->delete();
            if ($value !== null) {
                $products[$index]->attributeValues()->create(['attribute_id' => $shared->id, 'value' => $value]);
            }
        }
        $payload = $this->payload($group, $axis, $individual, $products);
        if (! $equal) {
            $this->expectException(ValidationException::class);
        }
        $this->replace($actor, $group, $payload, false);
        $this->assertSame(2, $group->products()->count());
    }

    public static function sharedValues(): iterable
    {
        yield 'both absent' => [null, null, true];
        yield 'one absent' => [null, 'filled', false];
        yield 'same list' => [['a', 'b'], ['a', 'b'], true];
        yield 'list order matters' => [['a', 'b'], ['b', 'a'], false];
        yield 'number vs string' => [1, '1', false];
        yield 'false vs zero' => [false, 0, false];
        yield 'whole decimal' => [1, 1.0, true];
    }

    public function test_failure_after_membership_sync_rolls_back_all_roles_and_allows_retry(): void
    {
        [$actor, $group, $axis, $individual, $shared, $products] = $this->fixtures();
        $payload = $this->payload($group, $axis, $individual, $products);
        $payload['product_ids'] = [$products[0]->id, $products[2]->id];
        $payload['axis_attribute_ids'] = [$shared->id, $axis->id];
        $before = $this->composition($group);
        AuditLog::creating(static function (): void {
            throw new RuntimeException('Injected audit failure');
        });
        try {
            app(ProductGroupManagementService::class)->update($actor, $group, $payload);
            $this->fail('Expected audit failure.');
        } catch (RuntimeException $exception) {
            $this->assertSame('Injected audit failure', $exception->getMessage());
        } finally {
            AuditLog::flushEventListeners();
        }
        $this->assertSame($before, $this->composition($group));
        $this->assertDatabaseCount('audit_logs', 0);
        $saved = app(ProductGroupManagementService::class)->update($actor, $group, $payload);
        $this->assertEqualsCanonicalizing([$products[0]->id, $products[2]->id], $saved->products->modelKeys());
        $this->assertDatabaseCount('audit_logs', 1);
    }

    /** @param array{name: string, code: string, axis_attribute_ids: list<int>, individual_attribute_ids: list<int>, product_ids: list<int>} $payload */
    private function replace(User $actor, ProductGroup $group, array $payload, bool $bulk): void
    {
        $service = app(ProductGroupManagementService::class);
        if ($bulk) {
            $service->applyBulk($actor, [['action' => 'update', 'group_id' => $group->id, ...$payload]]);
        } else {
            $service->update($actor, $group, $payload);
        }
    }

    /** @return array{User, ProductGroup, Attribute, Attribute, Attribute, list<Product>} */
    private function fixtures(): array
    {
        $actor = User::factory()->create();
        $category = Category::factory()->create();
        $axis = Attribute::factory()->create(['type' => 'string']);
        $individual = Attribute::factory()->create(['type' => 'text']);
        $shared = Attribute::factory()->create(['type' => 'string']);
        $category->attributes()->attach([$axis->id, $individual->id, $shared->id]);
        $products = Product::factory()->count(3)->create(['category_id' => $category->id, 'brand_id' => null])->all();
        foreach ($products as $product) {
            $product->attributeValues()->createMany([
                ['attribute_id' => $axis->id, 'value' => 'same'],
                ['attribute_id' => $shared->id, 'value' => 'common'],
            ]);
        }
        $group = ProductGroup::factory()->create();
        $group->axes()->attach($axis);
        $group->individualAttributes()->attach($individual);
        $group->products()->attach([$products[0]->id, $products[1]->id]);

        return [$actor, $group, $axis, $individual, $shared, $products];
    }

    /** @param list<Product> $products
     * @return array{name: string, code: string, axis_attribute_ids: list<int>, individual_attribute_ids: list<int>, product_ids: list<int>}
     */
    private function payload(ProductGroup $group, Attribute $axis, Attribute $individual, array $products): array
    {
        return ['name' => $group->name, 'code' => $group->code, 'axis_attribute_ids' => [$axis->id],
            'individual_attribute_ids' => [$individual->id], 'product_ids' => [$products[0]->id, $products[1]->id]];
    }

    /** @return array<string, mixed> */
    private function composition(ProductGroup $group): array
    {
        return ['name' => $group->fresh()->name, 'axes' => $group->axes()->pluck('attributes.id')->all(),
            'individuals' => $group->individualAttributes()->pluck('attributes.id')->all(),
            'products' => $group->products()->orderBy('products.id')->pluck('products.id')->all()];
    }
}
