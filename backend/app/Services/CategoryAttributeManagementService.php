<?php

namespace App\Services;

use App\Exceptions\CategoryAssignmentsConflict;
use App\Models\Attribute;
use App\Models\AttributeGroup;
use App\Models\Category;
use App\Models\User;
use App\Queries\CategoryAssignmentsQuery;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** @phpstan-import-type Snapshot from CategoryAssignmentsQuery */
class CategoryAttributeManagementService
{
    public function __construct(
        private readonly AuditLogService $auditLogService,
        private readonly CatalogAttributeIntegrityService $integrityService,
        private readonly CategoryAssignmentsQuery $assignmentsQuery,
    ) {}

    /** @return Snapshot */
    public function snapshot(Category $category): array
    {
        return $this->assignmentsQuery->snapshot($category->id);
    }

    /**
     * @param  list<array{id: int, sort_order?: int}>  $groups
     * @param  list<array{id: int, sort_order?: int, is_required?: bool}>  $attributes
     * @return Snapshot
     */
    public function replaceAssignments(User $actor, Category $category, array $groups, array $attributes, string $revision): array
    {
        return DB::transaction(function () use ($actor, $category, $groups, $attributes, $revision): array {
            $category = $this->lockCategoryAndProducts($category);
            $groupAssignments = $this->groupAssignments($groups);
            $attributeAssignments = $this->attributeAssignments($attributes);
            $groupIds = array_keys($groupAssignments);
            $attributeIds = array_keys($attributeAssignments);

            $groupsToLock = $category->attributeGroups()->pluck('attribute_groups.id')->merge($groupIds)->unique();
            // Share locks prevent dictionary deletion while allowing foreign-key checks by other categories.
            $lockedGroups = AttributeGroup::query()->whereKey($groupsToLock->all())->orderBy('id')->sharedLock()->get();
            $lockedAttributes = $this->lockAttributes($category, $attributeIds)->keyBy('id');
            $current = $this->snapshot($category);
            if ($current['revision'] !== $revision) {
                throw new CategoryAssignmentsConflict;
            }

            if (array_diff($groupIds, $lockedGroups->modelKeys()) !== []) {
                throw ValidationException::withMessages(['attribute_groups' => ['Одна из выбранных групп больше не существует.']]);
            }
            $this->assertAttributeGroupsAreAssigned($lockedAttributes, $attributeIds, $groupIds, $current);
            $this->integrityService->assertCategoryAssignmentsCanBeReplaced($category, $attributeIds);

            $before = $this->auditLogService->capture($category);
            $category->attributeGroups()->sync($groupAssignments);
            $category->attributes()->sync($attributeAssignments);
            $this->auditLogService->recordUpdated($actor, 'category.assignments-updated', $category, $before, [
                'attribute_group_ids' => $groupIds,
                'attribute_ids' => $attributeIds,
            ]);

            return $this->snapshot($category);
        });
    }

    /** @param array<int, array{id: int, sort_order?: int, is_required?: bool}> $attributes */
    public function replace(User $actor, Category $category, array $attributes): Category
    {
        return DB::transaction(function () use ($actor, $category, $attributes): Category {
            $category = $this->lockCategoryAndProducts($category);
            $assignments = $this->attributeAssignments($attributes);
            $this->lockAttributes($category, array_keys($assignments));

            $this->integrityService->assertCategoryAssignmentsCanBeReplaced($category, array_keys($assignments));

            $before = $this->auditLogService->capture($category);
            $category->attributes()->sync($assignments);
            $this->auditLogService->recordUpdated($actor, 'category.attributes-updated', $category, $before, [
                'attribute_ids' => array_keys($assignments),
            ]);

            return $category->load(['attributes.options']);
        });
    }

    /**
     * @param  array<int, array{id: int, sort_order?: int, is_required?: bool}>  $attributes
     * @return array<int, array{sort_order: int, is_required: bool}>
     */
    private function attributeAssignments(array $attributes): array
    {
        return collect($attributes)->mapWithKeys(static fn (array $attribute, int $index): array => [
            $attribute['id'] => [
                'sort_order' => $attribute['sort_order'] ?? $index,
                'is_required' => $attribute['is_required'] ?? false,
            ],
        ])->all();
    }

    /**
     * @param  array<array-key, mixed>  $values
     * @return array<int, int>
     */
    private function integerIds(array $values): array
    {
        $ids = [];
        foreach ($values as $value) {
            if (! is_int($value)) {
                throw new \LogicException('Expected an integer attribute identifier.');
            }
            $ids[] = $value;
        }

        return $ids;
    }

    /** @param array<int, array{id: int, sort_order?: int}> $groups */
    public function replaceGroups(User $actor, Category $category, array $groups): Category
    {
        return DB::transaction(function () use ($actor, $category, $groups): Category {
            $category = $this->lockCategoryAndProducts($category);
            $assignments = $this->groupAssignments($groups);
            $removedAttributeIds = Attribute::query()
                ->whereNotNull('attribute_group_id')
                ->when($assignments !== [], fn ($query) => $query->whereNotIn('attribute_group_id', array_keys($assignments)))
                ->when($assignments === [], fn ($query) => $query)
                ->pluck('id');
            $remainingAttributeIds = $this->integerIds($category->attributes()->whereNotIn('attributes.id', $removedAttributeIds)->pluck('attributes.id')->all());
            Attribute::query()->whereIn('id', $removedAttributeIds)->orderBy('id')->lockForUpdate()->get();

            $this->integrityService->assertCategoryAssignmentsCanBeReplaced($category, $remainingAttributeIds, 'attribute_groups');

            $before = $this->auditLogService->capture($category);
            $category->attributeGroups()->sync($assignments);
            $category->attributes()->detach($removedAttributeIds);
            $this->auditLogService->recordUpdated($actor, 'category.attribute-groups-updated', $category, $before, ['attribute_group_ids' => array_keys($assignments)]);

            return $category->load('attributeGroups');
        });
    }

    private function lockCategoryAndProducts(Category $category): Category
    {
        $lockedCategory = Category::query()->whereKey($category->id)->lockForUpdate()->firstOrFail();
        $lockedCategory->products()->orderBy('id')->lockForUpdate()->get(['id']);

        return $lockedCategory;
    }

    /**
     * @param  list<int>  $attributeIds
     * @return Collection<int, Attribute>
     */
    private function lockAttributes(Category $category, array $attributeIds): Collection
    {
        $ids = $category->attributes()->pluck('attributes.id')->merge($attributeIds)->unique();

        return Attribute::query()->whereKey($ids->all())->orderBy('id')->lockForUpdate()->get();
    }

    /**
     * @param  array<int, array{id: int, sort_order?: int}>  $groups
     * @return array<int, array{sort_order: int}>
     */
    private function groupAssignments(array $groups): array
    {
        return collect($groups)->mapWithKeys(static fn (array $group, int $index): array => [
            $group['id'] => ['sort_order' => $group['sort_order'] ?? $index],
        ])->all();
    }

    /**
     * @param  Collection<array-key, Attribute>  $lockedAttributes
     * @param  list<int>  $attributeIds
     * @param  list<int>  $groupIds
     * @param  Snapshot  $current
     */
    private function assertAttributeGroupsAreAssigned(Collection $lockedAttributes, array $attributeIds, array $groupIds, array $current): void
    {
        $currentGroupIds = array_column($current['attribute_groups'], 'id');
        $currentAttributeIds = array_column($current['attributes'], 'id');
        foreach ($attributeIds as $attributeId) {
            $attribute = $lockedAttributes->get($attributeId);
            if ($attribute === null) {
                throw ValidationException::withMessages(['attributes' => ['Одна из выбранных характеристик больше не существует.']]);
            }

            $groupId = $attribute->attribute_group_id;
            if ($groupId === null || in_array($groupId, $groupIds, true)) {
                continue;
            }

            // Existing legacy assignments can remain when their group was already absent.
            if (! in_array($groupId, $currentGroupIds, true) && in_array($attributeId, $currentAttributeIds, true)) {
                continue;
            }

            throw ValidationException::withMessages(['attributes' => ['Для выбранной характеристики укажите её группу.']]);
        }
    }
}
