<?php

namespace App\Support;

use App\Models\Attribute;
use Illuminate\Database\Eloquent\Collection;

final readonly class ProductExportColumns
{
    /** @param Collection<int, Attribute> $attributes */
    public function __construct(
        public Collection $attributes,
        public int $imageCount,
    ) {}

    /** @return non-empty-list<string> */
    public function headers(): array
    {
        $headers = [
            ...array_values(ProductWorkbookSchema::MANAGER_HEADERS),
            ...$this->attributes->map(fn (Attribute $attribute): string => $attribute->name.($attribute->unit ? ' ('.$attribute->unit.')' : ''))->all(),
        ];
        for ($number = 1; $number <= $this->imageCount; $number++) {
            $headers[] = 'Изображение '.$number;
        }

        return $headers;
    }

    /** @return array<int, int> */
    public function imageWidths(): array
    {
        $imageStart = count(ProductWorkbookSchema::MANAGER_HEADERS) + $this->attributes->count();

        return $this->imageCount === 0 ? [] : array_fill($imageStart, $this->imageCount, 48);
    }
}
