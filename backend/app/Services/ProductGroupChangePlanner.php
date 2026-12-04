<?php

namespace App\Services;

use App\Queries\ProductGroupImportReferenceQuery;

/**
 * @phpstan-import-type GroupRow from ProductGroupWorkbookReader
 * @phpstan-import-type MemberRow from ProductGroupWorkbookReader
 * @phpstan-import-type ImportError from ProductGroupWorkbookReader
 *
 * @phpstan-type EditableGroupChange array{action: 'create'|'update', group_id: int|null, code: string, name: string, axis_attribute_ids: list<int>, individual_attribute_ids?: list<int>, product_ids: list<int>}
 * @phpstan-type GroupChange array{action: 'disband', group_id: int}|EditableGroupChange
 * @phpstan-type References array{groups: array<int|string, int>, products: array<int|string, int>, axes: array<int, string>, axis_ids_by_label: array<int|string, int>, individual_ids_by_label: array<int|string, int>}
 */
final class ProductGroupChangePlanner
{
    private const ACTIONS = ['не изменять' => 'none', 'создать' => 'create', 'изменить' => 'update', 'расформировать' => 'disband'];

    public function __construct(
        private readonly ProductGroupAxisChoices $axisChoices,
        private readonly ProductGroupImportReferenceQuery $references,
        private readonly ProductGroupImportRowPlanner $rows,
    ) {}

    /**
     * @param  list<GroupRow>  $groups
     * @param  array<string, list<MemberRow>>  $members
     * @param  list<ImportError>  $errors
     *
     * @param-out list<ImportError> $errors
     *
     * @return list<GroupChange>
     */
    public function build(array $groups, array $members, array &$errors): array
    {
        $references = $this->prepareReferences($groups, $members);
        $changes = [];
        $keys = $targetCodes = [];
        foreach ($groups as $row) {
            $change = $this->planRow($row, $members[$row['key']] ?? [], $references, $keys, $targetCodes);
            if (is_string($change)) {
                $errors[] = $this->error($row, $change);
            } elseif ($change !== null) {
                $changes[] = $change;
            }
        }
        $this->checkProductOverlap($changes, $errors);

        return $changes;
    }

    /** @param list<GroupRow> $groups
     * @param  array<string, list<MemberRow>>  $members
     * @return References
     */
    private function prepareReferences(array $groups, array $members): array
    {
        $codes = $skus = $memberKeys = [];
        foreach ($groups as $row) {
            $action = self::ACTIONS[mb_strtolower($row['action'])] ?? null;
            if ($row['key'] === '') {
                continue;
            }
            if ($action === 'update' || $action === 'disband') {
                $source = $row['source'] !== '' ? $row['source'] : $row['key'];
                $codes[$source] = $source;
            }
            if ($action === 'create' || $action === 'update') {
                $memberKeys[$row['key']] = true;
            }
        }
        foreach ($memberKeys as $key => $_) {
            foreach ($members[$key] ?? [] as $member) {
                $skus[$member['sku']] = $member['sku'];
            }
        }
        $attributes = $this->references->attributes();
        $axes = $this->axisChoices->forAttributes($attributes->whereNotIn('type', ['text', 'multiselect']));

        return [
            'groups' => $this->references->groupIds(array_values($codes)),
            'products' => $this->references->productIds(array_values($skus)),
            'axes' => $axes,
            'axis_ids_by_label' => array_flip($axes),
            'individual_ids_by_label' => array_flip($this->axisChoices->forAttributes($attributes)),
        ];
    }

    /** @param GroupRow $row
     * @param  list<MemberRow>  $members
     * @param  References  $references
     * @param  array<int|string, true>  $keys
     * @param  array<int|string, true>  $targetCodes
     * @return GroupChange|string|null
     */
    private function planRow(array $row, array $members, array $references, array &$keys, array &$targetCodes): array|string|null
    {
        $action = self::ACTIONS[mb_strtolower($row['action'])] ?? null;
        if ($action === null) {
            return 'Выберите действие: «Не изменять», «Создать», «Изменить» или «Расформировать».';
        }
        if ($action === 'none') {
            return null;
        }
        if ($row['key'] === '') {
            return 'Укажите ключ группы.';
        }
        if (isset($keys[$row['key']])) {
            return 'Ключ группы повторяется на листе «Группы».';
        }
        $keys[$row['key']] = true;
        $source = $row['source'] !== '' ? $row['source'] : $row['key'];
        $groupId = $action === 'create' ? null : ($references['groups'][$source] ?? null);
        if ($action !== 'create' && $groupId === null) {
            return "Группа с исходным кодом «{$source}» не найдена.";
        }
        if ($action === 'disband') {
            return ['action' => 'disband', 'group_id' => $groupId];
        }

        return $this->rows->plan($row, $action, $groupId, $members, $references, $targetCodes);
    }

    /** @param list<GroupChange> $changes
     * @param  list<ImportError>  $errors
     *
     * @param-out list<ImportError> $errors
     */
    private function checkProductOverlap(array $changes, array &$errors): void
    {
        $seenProducts = [];
        foreach ($changes as $change) {
            foreach ($change['product_ids'] ?? [] as $id) {
                if (isset($seenProducts[$id])) {
                    $errors[] = ['sheet' => 'Состав', 'row' => '—', 'name' => (string) $id, 'messages' => ['SKU включён в состав нескольких итоговых групп.'], 'values' => []];
                }
                $seenProducts[$id] = true;
            }
        }
    }

    /** @param GroupRow $row
     * @return ImportError
     */
    private function error(array $row, string $message): array
    {
        return ['sheet' => 'Группы', 'row' => $row['row'], 'name' => $row['key'] ?: null, 'messages' => [$message], 'values' => $row];
    }
}
