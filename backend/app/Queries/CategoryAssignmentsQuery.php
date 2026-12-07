<?php

namespace App\Queries;

use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * @phpstan-type GroupAssignment array{id: int, sort_order: int}
 * @phpstan-type AttributeAssignment array{id: int, sort_order: int, is_required: bool, attribute_group_id: int|null}
 * @phpstan-type Snapshot array{revision: string, attribute_groups: list<GroupAssignment>, attributes: list<AttributeAssignment>}
 */
final class CategoryAssignmentsQuery
{
    /** @return Snapshot */
    public function snapshot(int $categoryId): array
    {
        $groups = DB::table('category_attribute_group as assignment')
            ->join('attribute_groups as definition', 'definition.id', '=', 'assignment.attribute_group_id')
            ->where('assignment.category_id', $categoryId)
            ->selectRaw('0 as kind, definition.id, assignment.sort_order, definition.name, null as attribute_group_id, false as is_required');

        $attributes = DB::table('category_attribute as assignment')
            ->join('attributes as definition', 'definition.id', '=', 'assignment.attribute_id')
            ->where('assignment.category_id', $categoryId)
            ->selectRaw('1 as kind, definition.id, assignment.sort_order, definition.name, definition.attribute_group_id, assignment.is_required');

        // A single statement reads both assignment sets from the same database snapshot.
        /** @var Collection<int, object{kind: int|numeric-string, id: int|numeric-string, sort_order: int|numeric-string, attribute_group_id: int|numeric-string|null, is_required: bool|int|numeric-string}> $rows */
        $rows = $groups->unionAll($attributes)->orderBy('sort_order')->orderBy('name')->orderBy('id')->get();
        $groupAssignments = [];
        $attributeAssignments = [];
        foreach ($rows as $row) {
            $assignment = ['id' => (int) $row->id, 'sort_order' => (int) $row->sort_order];
            if ((int) $row->kind === 0) {
                $groupAssignments[] = $assignment;
            } else {
                $attributeAssignments[] = $assignment + [
                    'attribute_group_id' => $row->attribute_group_id === null ? null : (int) $row->attribute_group_id,
                    'is_required' => (bool) $row->is_required,
                ];
            }
        }

        return [
            'revision' => hash('sha256', json_encode([$categoryId, $groupAssignments, $attributeAssignments], JSON_THROW_ON_ERROR)),
            'attribute_groups' => $groupAssignments,
            'attributes' => $attributeAssignments,
        ];
    }
}
