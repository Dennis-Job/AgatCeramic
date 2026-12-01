<?php

namespace App\Services;

use App\Models\Category;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CategoryManagementService
{
    public function __construct(
        private readonly AuditLogService $auditLogService,
        private readonly CatalogSkuService $skuService,
        private readonly MediaManagementService $mediaService,
        private readonly SeoRedirectHistory $redirects,
    ) {}

    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): Category
    {
        return DB::transaction(function () use ($actor, $attributes): Category {
            $documentIds = $attributes['document_ids'] ?? [];
            unset($attributes['document_ids']);
            $parentId = $this->parentId($attributes['parent_id'] ?? null);
            $parent = $this->lockParent($parentId);
            $this->ensureParentCanBeAssigned(null, $parentId, $parent);
            $category = new Category($attributes);
            $category->sku_prefix = $this->skuService->prefixForNewCategory($parent);
            $category->save();
            $category->documents()->sync($this->documentOrder($documentIds));
            $this->auditLogService->record($actor, 'category.created', $category);

            return $category->load(['image', 'documents']);
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, Category $category, array $attributes): Category
    {
        return DB::transaction(function () use ($actor, $category, $attributes): Category {
            $documentIds = $attributes['document_ids'] ?? null;
            unset($attributes['document_ids']);
            $categories = array_key_exists('parent_id', $attributes) && $attributes['parent_id'] !== null
                ? Category::query()->orderBy('id')->lockForUpdate()->get()
                : null;
            $category = $categories?->firstWhere('id', $category->id)
                ?? Category::query()->whereKey($category->id)->lockForUpdate()->firstOrFail();
            $before = $this->auditLogService->capture($category);
            $originalParentId = $category->parent_id;
            $originalImageId = $category->image_id;
            $oldPublicSlug = $category->is_active ? $category->slug : null;
            $parent = null;

            if (array_key_exists('parent_id', $attributes)) {
                $parent = $attributes['parent_id'] === null
                    ? null
                    : $categories?->firstWhere('id', $attributes['parent_id']);
                $this->ensureParentCanBeAssigned($category, $this->parentId($attributes['parent_id']), $parent, $categories);
            }
            if (($attributes['is_parent'] ?? true) === false && $category->children()->exists()) {
                throw ValidationException::withMessages(['is_parent' => ['A category with children must remain a parent category.']]);
            }

            if (in_array($attributes['uses_collections'] ?? true, [false, 0, '0'], true) && $category->products()->whereNotNull('collection_id')->exists()) {
                throw ValidationException::withMessages(['uses_collections' => ['Collections cannot be disabled while products in this category are assigned to a collection.']]);
            }
            $category->fill($attributes)->save();
            if ($documentIds !== null) {
                $category->documents()->sync($this->documentOrder($documentIds));
            }
            if (array_key_exists('parent_id', $attributes) && $attributes['parent_id'] !== $originalParentId) {
                $this->skuService->reassignSubtree($category, $parent);
            }
            if ($oldPublicSlug !== null && $oldPublicSlug !== $category->slug) {
                $this->redirects->record('/category/'.$oldPublicSlug, $category);
            }
            $this->auditLogService->recordUpdated($actor, 'category.updated', $category, $before);
            if ($originalImageId !== null && $category->image_id !== $originalImageId) {
                $this->mediaService->deleteIfUnused($actor, $originalImageId);
            }

            return $category->load(['image', 'documents']);
        }, 3);
    }

    public function delete(User $actor, Category $category): void
    {
        DB::transaction(function () use ($actor, $category): void {
            $category = Category::query()->whereKey($category->id)->lockForUpdate()->firstOrFail();
            $imageId = $category->image_id;
            $this->auditLogService->record($actor, 'category.deleted', $category);
            $category->delete();
            if ($imageId !== null) {
                $this->mediaService->deleteIfUnused($actor, $imageId);
            }
        }, 3);
    }

    /** @return Collection<int, Category> */
    public function tree(): Collection
    {
        return $this->buildTree(false);
    }

    /** @return Collection<int, Category> */
    public function overview(): Collection
    {
        return $this->buildTree(true);
    }

    /** @return Collection<int, Category> */
    private function buildTree(bool $includeAssignments): Collection
    {
        $relations = ['image', 'documents'];
        if ($includeAssignments) {
            $relations = [...$relations, 'attributes.options', 'attributeGroups'];
        }
        $categories = Category::query()->with($relations)->orderBy('sort_order')->orderBy('name')->get();
        $byParent = $categories->groupBy('parent_id');
        $attach = function (mixed $category) use (&$attach, $byParent): Category {
            if (! $category instanceof Category) {
                throw new \LogicException('Category tree contains an invalid record.');
            }
            $category->setRelation('children', $byParent->get($category->id, collect())->map($attach)->values());

            return $category;
        };

        return $byParent->get(null, collect())->map($attach)->values();
    }

    private function lockParent(?int $parentId): ?Category
    {
        if ($parentId === null) {
            return null;
        }

        return Category::query()->whereKey($parentId)->lockForUpdate()->first();
    }

    /** @return array<int, array{sort_order: int}> */
    private function documentOrder(mixed $ids): array
    {
        if (! is_array($ids)) {
            throw new \InvalidArgumentException('Document IDs must be an array.');
        }
        $ordered = [];
        $position = 0;
        foreach ($ids as $id) {
            if (! is_int($id)) {
                throw new \InvalidArgumentException('Document IDs must be integers.');
            }
            $ordered[$id] = ['sort_order' => $position];
            $position++;
        }

        return $ordered;
    }

    private function parentId(mixed $parentId): ?int
    {
        if ($parentId !== null && ! is_int($parentId)) {
            throw ValidationException::withMessages(['parent_id' => ['The parent category identifier must be an integer.']]);
        }

        return $parentId;
    }

    /** @param Collection<int, Category>|null $categories */
    private function ensureParentCanBeAssigned(?Category $category, ?int $parentId, ?Category $parent, ?Collection $categories = null): void
    {
        if ($parentId === null) {
            return;
        }
        if ($category?->id === $parentId) {
            throw ValidationException::withMessages(['parent_id' => ['A category cannot be its own parent.']]);
        }

        if ($parent?->is_parent !== true) {
            throw ValidationException::withMessages(['parent_id' => ['The selected category cannot be a parent category.']]);
        }
        while ($parent !== null) {
            if ($parent->id === $category?->id) {
                throw ValidationException::withMessages(['parent_id' => ['A category cannot be placed inside its descendant.']]);
            }
            $parent = $categories?->firstWhere('id', $parent->parent_id) ?? $parent->parent;
        }
    }
}
