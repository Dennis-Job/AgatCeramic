<?php

namespace App\Services;

use App\Models\Attribute;
use App\Models\Product;
use App\Models\ProductImage;
use App\Support\ExcelWorkbookFormat;
use App\Support\ProductExportColumns;
use App\Support\ProductWorkbookSchema;
use DateTimeInterface;
use Illuminate\Support\Facades\Storage;

final class ProductExportRowMapper
{
    /** @return list<DateTimeInterface|float|int|string|null> */
    public function manager(Product $product, ProductExportColumns $columns): array
    {
        $values = $product->attributeValues->keyBy('attribute_id');

        return [
            (string) $product->sku,
            $product->article_number,
            $product->barcode === null ? null : (string) $product->barcode,
            $product->name,
            $product->description,
            $product->category?->name,
            $product->brand?->name,
            $product->collection?->name,
            ProductWorkbookSchema::UNIT_LABELS[$product->unit] ?? $product->unit,
            (float) $product->price,
            $product->old_price === null ? null : (float) $product->old_price,
            $product->stock_quantity,
            $product->is_active ? 'Да' : 'Нет',
            $product->is_on_sale ? 'Да' : 'Нет',
            $product->groupMembership?->group?->code,
            $product->groupMembership?->group?->name,
            $product->created_at,
            $product->updated_at,
            ...$columns->attributes->map(fn (Attribute $attribute): float|int|string|null => $this->cellValue(
                $attribute, $values->get($attribute->id)?->value,
            ))->all(),
            ...array_pad($product->images->map(fn (ProductImage $image): string => url(Storage::disk($image->disk)->url($image->path)))->all(), $columns->imageCount, null),
        ];
    }

    /** @return list<string|null> */
    public function seo(Product $product): array
    {
        return [
            (string) $product->sku, $product->name, $product->slug,
            $product->category?->name, $product->category?->slug,
            $product->brand?->name, $product->brand?->slug,
        ];
    }

    private function cellValue(Attribute $attribute, mixed $value): float|int|string|null
    {
        if ($value === null) {
            return null;
        }
        if (is_bool($value)) {
            return $value ? 'Да' : 'Нет';
        }
        if ($attribute->type === 'select' || $attribute->type === 'multiselect') {
            return $this->optionValue($attribute, $value);
        }
        if (is_float($value) || is_int($value) || is_string($value)) {
            return $value;
        }

        return ExcelWorkbookFormat::stringValue($value);
    }

    private function optionValue(Attribute $attribute, mixed $value): string
    {
        $labels = $attribute->options->pluck('label', 'value');
        $display = array_map(function (mixed $option) use ($labels): string {
            $fallback = ExcelWorkbookFormat::stringValue($option);
            $label = $labels->get($fallback);

            return is_string($label) ? $label : $fallback;
        }, is_array($value) ? $value : [$value]);
        if ($attribute->type === 'multiselect') {
            $display = array_map(static fn (string $label): string => strpbrk($label, ';"') === false ? $label : '"'.str_replace('"', '""', $label).'"', $display);
        }

        return implode('; ', $display);
    }
}
