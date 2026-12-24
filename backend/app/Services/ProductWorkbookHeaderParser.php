<?php

namespace App\Services;

use App\Models\Attribute;
use App\Support\ProductWorkbookSchema;
use Illuminate\Validation\ValidationException;

/** Resolves workbook column names; row values and catalogue mutations belong to the importer. */
final class ProductWorkbookHeaderParser
{
    public function __construct(private readonly ProductImportValueParser $values) {}

    /** @param list<mixed> $values
     * @return list<string>
     */
    public function normalize(array $values, bool $requireLegacy = true): array
    {
        $headers = array_map(static function (mixed $value): string {
            if (! is_string($value)) {
                return '';
            }

            return trim(preg_replace('/^\xEF\xBB\xBF/', '', $value) ?? $value);
        }, $values);

        while ($headers !== [] && end($headers) === '') {
            array_pop($headers);
        }
        if ($headers === [] || in_array('', $headers, true)) {
            throw ValidationException::withMessages(['file' => ['Все заголовки XLSX должны быть непустыми текстовыми значениями.']]);
        }
        if (count($headers) !== count(array_unique($headers))) {
            throw ValidationException::withMessages(['file' => ['Заголовки XLSX не должны повторяться.']]);
        }
        $missing = $requireLegacy ? array_values(array_diff(ProductWorkbookSchema::REQUIRED_IMPORT_HEADERS, $headers)) : [];
        if ($missing !== []) {
            throw ValidationException::withMessages(['file' => ['В XLSX отсутствуют обязательные столбцы: '.implode(', ', $missing).'.']]);
        }

        return $headers;
    }

    /** @param list<string> $headers
     * @param  list<array<string, mixed>>  $seoAttributes
     * @return list<string>
     */
    public function localized(array $headers, array $seoAttributes): array
    {
        $baseHeaders = array_flip(ProductWorkbookSchema::MANAGER_HEADERS);
        $baseHeaders['Основное изображение'] = 'primary_image_url';
        $attributeHeaders = $this->attributeHeaders($seoAttributes);
        $normalized = array_map(fn (string $header): string => $baseHeaders[$header] ?? $this->attributeOrImage($header, $attributeHeaders), $headers);
        if (count($normalized) !== count(array_unique($normalized))) {
            throw ValidationException::withMessages(['file' => ['Несколько столбцов ссылаются на одну характеристику.']]);
        }
        $required = ['sku', 'name', 'category_name', 'brand_name', 'unit', 'price', 'old_price', 'stock_quantity', 'is_active', 'is_on_sale'];
        $missing = array_diff($required, $normalized);
        if ($missing !== []) {
            $labels = array_map(static fn (string $field): string => ProductWorkbookSchema::MANAGER_HEADERS[$field], $missing);
            throw ValidationException::withMessages(['file' => ['В XLSX отсутствуют обязательные столбцы: '.implode(', ', $labels).'.']]);
        }

        return $normalized;
    }

    /**
     * @param  list<array<string, mixed>>  $seoAttributes
     * @return array<string, list<string>>
     */
    private function attributeHeaders(array $seoAttributes): array
    {
        $attributeHeaders = [];
        if ($seoAttributes !== []) {
            foreach ($seoAttributes as $attribute) {
                $name = $this->values->requiredString($attribute['Название'] ?? null, 1, 'Название характеристики');
                $unit = $this->values->nullableString($attribute['Единица измерения'] ?? null);
                $header = $name.($unit === null ? '' : ' ('.$unit.')');
                $attributeHeaders[$header][] = $this->values->requiredString($attribute['URL характеристики (slug)'] ?? null, 1, 'URL характеристики (slug)');
            }
        } else {
            foreach (Attribute::query()->get() as $attribute) {
                $header = $attribute->name.($attribute->unit ? ' ('.$attribute->unit.')' : '');
                $attributeHeaders[$header][] = $attribute->slug;
            }
        }

        return $attributeHeaders;
    }

    /** @param array<string, list<string>> $attributes */
    private function attributeOrImage(string $header, array $attributes): string
    {
        $matches = $attributes[$header] ?? [];
        if ($matches === [] && preg_match('/^Изображение ([1-9][0-9]*)$/u', $header, $imageColumn)) {
            return 'image_url.'.$imageColumn[1];
        }
        if (count($matches) !== 1) {
            throw ValidationException::withMessages(['file' => ["Столбец «{$header}» не найден или соответствует нескольким характеристикам. Проверьте лист SEO характеристик."]]);
        }

        return 'attribute.'.$matches[0];
    }
}
