<?php

namespace App\Services;

use App\Models\Category;
use App\Models\Product;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ProductManagementService
{
    public function __construct(
        private readonly AuditLogService $auditLogService,
        private readonly CatalogAttributeIntegrityService $integrityService,
        private readonly StorageCleanupService $storageCleanupService,
        private readonly ProductCompletenessService $completenessService,
        private readonly CatalogSkuService $skuService,
        private readonly ProductCollectionAssignmentValidator $collectionValidator,
        private readonly SeoRedirectHistory $redirects,
    ) {}

    /**
     * @param  array<string, mixed>  $attributes
     * @param  array<string, mixed>  $auditContext
     */
    public function create(User $actor, array $attributes, array $auditContext = [], bool $deferAudit = false): Product
    {
        return DB::transaction(function () use ($actor, $attributes, $auditContext, $deferAudit): Product {
            $category = Category::query()->whereKey($attributes['category_id'])->lockForUpdate()->firstOrFail();
            $this->collectionValidator->validate($category, null, $attributes);
            $attributes['sku'] = $this->skuService->generate($category);
            $product = Product::query()->create($attributes);
            if ($product->is_active) {
                $this->completenessService->assertCanActivate($product->load('category'));
            }
            if (! $deferAudit) {
                $this->auditLogService->record($actor, 'product.created', $product, $auditContext);
            }

            return $product;
        }, 3);
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @param  array<string, mixed>  $auditContext
     */
    public function update(User $actor, Product $product, array $attributes, array $auditContext = [], bool $deferAudit = false): Product
    {
        return DB::transaction(function () use ($actor, $product, $attributes, $auditContext, $deferAudit): Product {
            $lockedCategoryIds = collect([$product->category_id, $attributes['category_id'] ?? $product->category_id])->unique()->sort()->values();
            $categories = Category::query()->whereKey($lockedCategoryIds)->orderBy('id')->lockForUpdate()->get()->keyBy('id');
            $product = Product::query()->whereKey($product->id)->lockForUpdate()->firstOrFail();
            if (! $lockedCategoryIds->contains($product->category_id)) {
                throw ValidationException::withMessages(['category_id' => ['The product category changed concurrently. Retry the request.']]);
            }
            $categoryId = $attributes['category_id'] ?? $product->category_id;
            $targetCategory = $categories->get($this->categoryId($categoryId));
            if ($targetCategory === null) {
                throw ValidationException::withMessages(['category_id' => ['The selected category is no longer available.']]);
            }
            $membership = $product->groupMembership()->first();
            if ($membership !== null) {
                foreach (['category_id', 'brand_id'] as $field) {
                    if (array_key_exists($field, $attributes) && $attributes[$field] !== $product->{$field}) {
                        throw ValidationException::withMessages([$field => ['A grouped product must be ungrouped before changing its category or brand.']]);
                    }
                }
            }
            if ($targetCategory->id !== $product->category_id) {
                $this->integrityService->assertProductCanUseCategory($product, $targetCategory);
            }
            $this->collectionValidator->validate($targetCategory, $product, $attributes);

            $before = $deferAudit ? [] : $this->auditLogService->capture($product);
            $oldSlug = $product->slug;
            $wasPublic = $product->is_active && $categories->get($product->category_id)?->is_active;
            $product->fill($attributes)->save();
            if (($attributes['is_active'] ?? false) === true) {
                $this->completenessService->assertCanActivate($product->load('category'));
            }
            if ($wasPublic && $oldSlug !== $product->slug) {
                $this->redirects->record('/products/'.$oldSlug, $product);
            }
            if (! $deferAudit) {
                $this->auditLogService->recordUpdated($actor, 'product.updated', $product, $before, $auditContext);
            }

            return $product;
        }, 3);
    }

    public function delete(User $actor, Product $product): void
    {
        DB::transaction(function () use ($actor, $product): void {
            $product = Product::query()->whereKey($product->id)->lockForUpdate()->firstOrFail();
            $membership = $product->groupMembership()->with('group')->first();
            $group = $membership?->group()->lockForUpdate()->first();
            $groupBefore = $group === null ? null : $this->auditLogService->capture($group);
            if ($group !== null && $group->products()->count() <= 2) {
                $this->auditLogService->record($actor, 'product-group.deleted', $group, ['trigger_product_id' => $product->id]);
                $group->delete();
            }
            $images = $product->images()->get(['disk', 'path'])->all();
            $this->auditLogService->record($actor, 'product.deleted', $product);
            foreach ($images as $image) {
                $this->storageCleanupService->schedule($image->disk, $image->path);
            }
            $product->delete();
            if ($group !== null && $group->exists && $groupBefore !== null) {
                $this->auditLogService->recordUpdated($actor, 'product-group.updated', $group, $groupBefore, ['trigger_product_id' => $product->id]);
            }

        });
    }

    private function categoryId(mixed $value): int
    {
        if (! is_int($value)) {
            throw new \LogicException('Validated category identifier is invalid.');
        }

        return $value;
    }
}
