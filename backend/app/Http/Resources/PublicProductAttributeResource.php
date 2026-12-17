<?php

namespace App\Http\Resources;

use App\Models\ProductAttributeValue;
use App\Support\ProductAttributeDisplay;
use Illuminate\Http\Request;

/** @extends ApiResource<ProductAttributeValue> */
class PublicProductAttributeResource extends ApiResource
{
    /** @return array<string, mixed> */
    #[\Override]
    public function toArray(Request $request): array
    {
        $attribute = $this->attribute;
        if ($attribute === null) {
            throw new \LogicException('Public product value must have an attribute.');
        }
        $group = $attribute->relationLoaded('group') ? $attribute->group : null;

        return [
            'id' => $attribute->id, 'slug' => $attribute->slug, 'name' => $attribute->name,
            'type' => $attribute->type, 'unit' => $attribute->unit, 'value' => $this->value,
            'display_value' => ProductAttributeDisplay::value($attribute, $this->value),
            'group' => $group === null ? null : ['id' => $group->id, 'name' => $group->name, 'sort_order' => (int) $group->sort_order],
        ];
    }
}
