<?php

namespace App\Services;

/**
 * @phpstan-import-type GroupRow from ProductGroupWorkbookReader
 * @phpstan-import-type MemberRow from ProductGroupWorkbookReader
 * @phpstan-import-type EditableGroupChange from ProductGroupChangePlanner
 * @phpstan-import-type References from ProductGroupChangePlanner
 */
final class ProductGroupImportRowPlanner
{
    /**
     * @param  GroupRow  $row
     * @param  'create'|'update'  $action
     * @param  list<MemberRow>  $members
     * @param  References  $references
     * @param  array<int|string, true>  $targetCodes
     * @return EditableGroupChange|string Validation message or planned change.
     */
    public function plan(array $row, string $action, ?int $groupId, array $members, array $references, array &$targetCodes): array|string
    {
        if ($row['code'] === '' || ! preg_match('/^[A-Za-z0-9][A-Za-z0-9._-]*$/', $row['code'])) {
            return 'Укажите код группы латиницей, цифрами, точкой, дефисом или подчёркиванием.';
        }
        if ($row['name'] === '' || mb_strlen($row['name']) > 255) {
            return 'Укажите название группы длиной до 255 символов.';
        }
        if (isset($targetCodes[$row['code']])) {
            return 'Итоговый код группы повторяется в файле.';
        }
        // Reserve before validating composition, matching the workbook's error priority.
        $targetCodes[$row['code']] = true;
        $roles = $this->attributeRoles($row, $references);
        if (is_string($roles)) {
            return $roles;
        }
        $productIds = $this->productIds($members, $references['products']);
        if (is_string($productIds)) {
            return $productIds;
        }
        $change = [
            'action' => $action, 'group_id' => $groupId, 'code' => $row['code'], 'name' => $row['name'],
            'axis_attribute_ids' => $roles['axes'], 'product_ids' => $productIds,
        ];
        if (array_key_exists('individuals', $row)) {
            $change['individual_attribute_ids'] = $roles['individuals'];
        }

        return $change;
    }

    /** @param GroupRow $row
     * @param  References  $references
     * @return array{axes: list<int>, individuals: list<int>}|string
     */
    private function attributeRoles(array $row, array $references): array|string
    {
        $axes = [];
        foreach ($row['axes'] as $label) {
            if (isset($references['axis_ids_by_label'][$label])) {
                $axes[] = $references['axis_ids_by_label'][$label];
            } elseif (preg_match('/^(\d+)\s*:/', $label, $match) && isset($references['axes'][(int) $match[1]])) {
                $axes[] = (int) $match[1];
            } else {
                return 'Выберите ось из выпадающего списка шаблона.';
            }
        }
        if ($axes === [] || count($axes) !== count(array_unique($axes))) {
            return 'Укажите от одной до двадцати неповторяющихся осей.';
        }
        $individuals = [];
        foreach ($row['individuals'] ?? [] as $label) {
            if (! isset($references['individual_ids_by_label'][$label])) {
                return 'Выберите индивидуальную характеристику из выпадающего списка шаблона.';
            }
            $individuals[] = $references['individual_ids_by_label'][$label];
        }
        if (count($individuals) !== count(array_unique($individuals)) || array_intersect($axes, $individuals) !== []) {
            return 'Индивидуальные характеристики не должны повторяться или совпадать с осями выбора.';
        }

        return compact('axes', 'individuals');
    }

    /** @param list<MemberRow> $members
     * @param  array<int|string, int>  $products
     * @return list<int>|string
     */
    private function productIds(array $members, array $products): array|string
    {
        if (count($members) < 2 || count($members) > 500) {
            return 'Для создания или изменения укажите полный состав из 2–500 SKU на листе «Состав».';
        }
        $skus = array_column($members, 'sku');
        if (count($skus) !== count(array_unique($skus))) {
            return 'SKU не должен повторяться в составе одной группы.';
        }
        $ids = [];
        foreach ($skus as $sku) {
            if (! isset($products[$sku])) {
                return 'Один или несколько SKU из состава не найдены.';
            }
            $ids[] = $products[$sku];
        }

        return $ids;
    }
}
