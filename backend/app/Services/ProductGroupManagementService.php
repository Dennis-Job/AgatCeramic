<?php

namespace App\Services;

use App\Models\ProductGroup;
use App\Models\ProductGroupMember;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * @phpstan-type CompositionPayload array{name: string, code: string, axis_attribute_ids: list<int>, individual_attribute_ids?: list<int>, product_ids: list<int>}
 * @phpstan-type BulkChange array{action: 'disband', group_id: int}|array{action: 'create'|'update', group_id: int|null, code: string, name: string, axis_attribute_ids: list<int>, individual_attribute_ids?: list<int>, product_ids: list<int>}
 */
class ProductGroupManagementService
{
    public function __construct(
        private readonly AuditLogService $auditLogService,
        private readonly ProductGroupCompositionValidator $compositionValidator,
    ) {}

    /**
     * @param  CompositionPayload  $payload
     */
    public function create(User $actor, array $payload): ProductGroup
    {
        return DB::transaction(function () use ($actor, $payload): ProductGroup {
            $group = ProductGroup::query()->create(['name' => $payload['name'], 'code' => $payload['code']]);
            $this->replaceComposition($group, $payload['axis_attribute_ids'], $payload['product_ids'], $payload['individual_attribute_ids'] ?? []);
            $this->auditLogService->record($actor, 'product-group.created', $group);

            return $this->load($group);
        });
    }

    /**
     * @param  array{name?: string, code?: string, axis_attribute_ids?: list<int>, individual_attribute_ids?: list<int>, product_ids?: list<int>}  $payload
     */
    public function update(User $actor, ProductGroup $group, array $payload): ProductGroup
    {
        return DB::transaction(function () use ($actor, $group, $payload): ProductGroup {
            $group = ProductGroup::query()->whereKey($group->id)->lockForUpdate()->firstOrFail();
            $before = $this->auditLogService->capture($group);
            $axisIds = $payload['axis_attribute_ids'] ?? $this->integerIds($group->axes()->pluck('attributes.id')->all());
            $individualIds = $payload['individual_attribute_ids'] ?? $this->integerIds($group->individualAttributes()->pluck('attributes.id')->all());
            $productIds = $payload['product_ids'] ?? $this->integerIds($group->products()->pluck('products.id')->all());
            $group->fill(array_intersect_key($payload, array_flip(['name', 'code'])))->save();
            $this->replaceComposition($group, $axisIds, $productIds, $individualIds);
            $this->auditLogService->recordUpdated($actor, 'product-group.updated', $group, $before);

            return $this->load($group);
        });
    }

    public function delete(User $actor, ProductGroup $group): void
    {
        DB::transaction(function () use ($actor, $group): void {
            $group = ProductGroup::query()->whereKey($group->id)->lockForUpdate()->firstOrFail();
            $this->auditLogService->record($actor, 'product-group.deleted', $group);
            $group->delete();
        });
    }

    public function revalidate(ProductGroup $group): void
    {
        $this->replaceComposition(
            $group,
            $this->integerIds($group->axes()->pluck('attributes.id')->all()),
            $this->integerIds($group->products()->pluck('products.id')->all()),
            $this->integerIds($group->individualAttributes()->pluck('attributes.id')->all()),
        );
    }

    /**
     * Applies a connected set of workbook changes in one transaction.  Existing
     * memberships are detached before compositions are replaced so a SKU can
     * move between groups in the same workbook without ever being persisted in
     * two groups.
     *
     * @param  list<BulkChange>  $changes
     * @param  array<string, mixed>  $auditContext
     */
    public function applyBulk(User $actor, array $changes, array $auditContext = []): void
    {
        DB::transaction(function () use ($actor, $changes, $auditContext): void {
            $existingIds = collect($changes)->pluck('group_id')->filter(static fn (mixed $id): bool => is_int($id))->unique()->sort()->values()->all();
            $groups = ProductGroup::query()->whereIn('id', $existingIds)->lockForUpdate()->get()->keyBy('id');
            if ($groups->count() !== count($existingIds)) {
                throw ValidationException::withMessages(['groups' => ['Группа вариантов была удалена до обработки файла.']]);
            }
            $beforeById = $groups->map(fn (ProductGroup $group): array => $this->auditLogService->capture($group))->all();

            // Detaching only the groups covered by this atomic component leaves
            // memberships of unrelated groups visible to replaceComposition.
            if ($existingIds !== []) {
                ProductGroupMember::query()->whereIn('product_group_id', $existingIds)->delete();
            }

            foreach ($changes as $change) {
                if ($change['action'] === 'disband') {
                    $group = $groups->get($change['group_id']);
                    if (! $group instanceof ProductGroup) {
                        throw ValidationException::withMessages(['groups' => ['Группа вариантов была удалена до обработки файла.']]);
                    }
                    $this->auditLogService->record($actor, 'product-group.deleted', $group, [...$auditContext, 'values' => $beforeById[$group->id]]);
                    $group->delete();

                    continue;
                }

                $group = $change['group_id'] !== null
                    ? $groups->get($change['group_id'])
                    : ProductGroup::query()->create(['name' => $change['name'], 'code' => $change['code']]);

                if (! $group instanceof ProductGroup) {
                    throw ValidationException::withMessages(['groups' => ['Группа вариантов была удалена до обработки файла.']]);
                }

                if ($change['group_id'] !== null) {
                    $group->fill(['name' => $change['name'], 'code' => $change['code']])->save();
                }
                $individualIds = $change['individual_attribute_ids'] ?? $this->integerIds($group->individualAttributes()->pluck('attributes.id')->all());
                $this->replaceComposition($group, $change['axis_attribute_ids'], $change['product_ids'], $individualIds);
                if ($change['group_id'] !== null) {
                    $this->auditLogService->recordUpdated($actor, 'product-group.updated', $group, $beforeById[$group->id], $auditContext);
                } else {
                    $this->auditLogService->record($actor, 'product-group.created', $group, $auditContext);
                }
            }
        });
    }

    /**
     * @param  list<int>  $axisIds
     * @param  list<int>  $productIds
     * @param  list<int>  $individualIds
     */
    private function replaceComposition(ProductGroup $group, array $axisIds, array $productIds, array $individualIds): void
    {
        $this->compositionValidator->validate($group, $axisIds, $productIds, $individualIds);

        $group->axes()->sync(collect($axisIds)->mapWithKeys(fn (int $id, int $index): array => [$id => ['sort_order' => $index]])->all());
        $group->individualAttributes()->sync(collect($individualIds)->mapWithKeys(fn (int $id, int $index): array => [$id => ['sort_order' => $index]])->all());
        $group->products()->sync($productIds);
    }

    /**
     * @param  iterable<mixed>  $values
     * @return list<int>
     */
    private function integerIds(iterable $values): array
    {
        $ids = [];
        foreach ($values as $value) {
            if (is_int($value)) {
                $ids[] = $value;
            }
        }

        return $ids;
    }

    public function load(ProductGroup $group): ProductGroup
    {
        return $group->load(['axes.options', 'individualAttributes', 'products.category', 'products.brand', 'products.primaryImage', 'products.attributeValues.attribute.options']);
    }
}
