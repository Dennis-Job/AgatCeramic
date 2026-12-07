<?php

namespace App\Http\Requests\Api\V1\Admin\Concerns;

trait ValidatesCategoryAssignments
{
    /** @return array<string, list<string>> */
    private function attributeRules(): array
    {
        return [
            'attributes' => ['present', 'array', 'max:500'],
            'attributes.*.id' => ['required', 'integer', 'distinct', 'exists:attributes,id'],
            'attributes.*.sort_order' => ['sometimes', 'integer', 'min:0', 'max:2147483647'],
            'attributes.*.is_required' => ['sometimes', 'boolean'],
        ];
    }

    /** @return array<string, list<string>> */
    private function groupRules(): array
    {
        return [
            'attribute_groups' => ['present', 'array', 'max:100'],
            'attribute_groups.*.id' => ['required', 'integer', 'distinct', 'exists:attribute_groups,id'],
            'attribute_groups.*.sort_order' => ['sometimes', 'integer', 'min:0'],
        ];
    }

    /** @return list<array{id: int, sort_order?: int, is_required?: bool}> */
    public function categoryAttributes(): array
    {
        $attributes = [];
        foreach (array_keys($this->array('attributes')) as $index) {
            $item = ['id' => $this->integer("attributes.{$index}.id")];
            if ($this->has("attributes.{$index}.sort_order")) {
                $item['sort_order'] = $this->integer("attributes.{$index}.sort_order");
            }
            if ($this->has("attributes.{$index}.is_required")) {
                $item['is_required'] = $this->boolean("attributes.{$index}.is_required");
            }
            $attributes[] = $item;
        }

        return $attributes;
    }

    /** @return list<array{id: int, sort_order?: int}> */
    public function attributeGroups(): array
    {
        $groups = [];
        foreach (array_keys($this->array('attribute_groups')) as $index) {
            $group = ['id' => $this->integer("attribute_groups.{$index}.id")];
            if ($this->has("attribute_groups.{$index}.sort_order")) {
                $group['sort_order'] = $this->integer("attribute_groups.{$index}.sort_order");
            }
            $groups[] = $group;
        }

        return $groups;
    }
}
