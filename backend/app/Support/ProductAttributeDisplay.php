<?php

namespace App\Support;

use App\Models\Attribute;
use App\Models\ProductAttributeValue;
use Illuminate\Database\Eloquent\Collection;

class ProductAttributeDisplay
{
    public static function value(Attribute $attribute, mixed $value): string
    {
        if (is_array($value)) {
            return implode(', ', array_map(fn (mixed $item): string => self::value($attribute, $item), $value));
        }
        if (is_bool($value)) {
            return $value ? 'Да' : 'Нет';
        }
        if (! is_scalar($value)) {
            return '';
        }
        $text = (string) $value;
        if (in_array($attribute->type, ['select', 'multiselect'], true)) {
            return $attribute->options->firstWhere('value', $text)->label ?? $text;
        }

        return in_array($attribute->type, ['integer', 'decimal'], true) ? str_replace('.', ',', $text) : $text;
    }

    /** @param  Collection<int, ProductAttributeValue>  $values */
    public static function sizeLabel(Collection $values): ?string
    {
        $value = $values->first(fn (ProductAttributeValue $value): bool => $value->attribute?->slug === 'razmer' && $value->attribute->is_visible_on_product_page);
        $attribute = $value?->attribute;
        if ($value === null || $attribute === null) {
            return null;
        }
        $label = trim(self::value($attribute, $value->value));
        if ($label === '') {
            return null;
        }
        $unit = trim($attribute->unit ?? '');

        return $unit === '' ? $label : $label.' '.$unit;
    }
}
