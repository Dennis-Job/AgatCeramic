<?php

namespace App\Http\Requests\Api\V1;

use App\Data\PublicCatalogAttributeFilter;
use App\Models\Attribute;
use App\Queries\PublicCatalogQuery;
use App\Support\CatalogAttributeOptionValue;
use Brick\Math\BigDecimal;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator as ValidationValidator;

class PublicCatalogRequest extends PublicCatalogScopeRequest
{
    /** @var Collection<int, Attribute>|null */
    private ?Collection $attributeDefinitions = null;

    /** @var list<PublicCatalogAttributeFilter> */
    private array $attributeFilters = [];

    /** @return list<PublicCatalogAttributeFilter> */
    public function attributeFilters(): array
    {
        return $this->attributeFilters;
    }

    /** @return Collection<int, Attribute>|null */
    public function attributeDefinitions(): ?Collection
    {
        return $this->attributeDefinitions;
    }

    /** @return array<string, mixed> */
    #[\Override]
    public function rules(): array
    {
        $scope = parent::rules();

        return [
            'category' => $scope['category'],
            'brand' => ['required_with:collection,collection_slug', 'nullable', ...self::SLUG_RULES],
            'collection' => ['sometimes', 'nullable', 'string', 'max:255'],
            'collection_slug' => ['sometimes', 'nullable', 'prohibits:collection', ...self::SLUG_RULES],
            'page' => ['sometimes', 'integer', 'min:1'],
            'include_filters' => ['sometimes', 'boolean'],
            'category_descendants' => $scope['category_descendants'],
            'in_stock' => ['sometimes', 'boolean'],
            'is_on_sale' => ['sometimes', 'boolean'],
            'price_from' => ['sometimes', 'string', 'max:20', 'regex:/^\d+(?:\.\d{1,2})?$/'],
            'price_to' => ['sometimes', 'string', 'max:20', 'regex:/^\d+(?:\.\d{1,2})?$/'],
            'sort' => ['sometimes', Rule::in(['name_asc', 'name_desc', 'price_asc', 'price_desc', 'newest'])],
            'attributes' => ['sometimes', 'string', 'max:65536', 'json'],
        ];
    }

    /** @return list<\Closure(ValidationValidator): void> */
    public function after(PublicCatalogQuery $query): array
    {
        return [function (ValidationValidator $validator) use ($query): void {
            $this->attributeFilters = [];
            if ($validator->errors()->isNotEmpty()) {
                return;
            }
            $this->validatePriceRange($validator);
            if (! $this->has('attributes')) {
                return;
            }
            $attributes = $this->decodeAttributes($validator);
            if ($attributes === null) {
                return;
            }
            $category = $this->input('category');
            $this->attributeDefinitions = $query->filterAttributes(is_string($category) ? $category : null);
            $allowed = $this->attributeDefinitions->keyBy('id');
            foreach ($attributes as $id => $filter) {
                $attribute = ctype_digit((string) $id) ? $allowed->get((int) $id) : null;
                if ($attribute === null || ! $filter instanceof \stdClass) {
                    $validator->errors()->add('attributes.'.$id, 'Характеристика недоступна для выбранной категории.');

                    continue;
                }
                $data = get_object_vars($filter);
                if ($this->validateAttributeFilter($validator, (string) $id, $attribute->type, $data)) {
                    $this->attributeFilters[] = new PublicCatalogAttributeFilter($attribute, $data);
                }
            }
        }];
    }

    private function validatePriceRange(ValidationValidator $validator): void
    {
        $from = $this->input('price_from');
        $to = $this->input('price_to');
        if (is_string($from) && is_string($to) && BigDecimal::of($from)->isGreaterThan(BigDecimal::of($to))) {
            $validator->errors()->add('price_to', 'Верхняя граница цены должна быть не меньше нижней.');
        }
    }

    /** @return array<array-key, mixed>|null */
    private function decodeAttributes(ValidationValidator $validator): ?array
    {
        $raw = $this->input('attributes');
        $attributes = is_string($raw) ? json_decode($raw) : null;
        if (! $attributes instanceof \stdClass || count(get_object_vars($attributes)) > 20) {
            $validator->errors()->add('attributes', 'Укажите объект не более чем из 20 характеристик.');

            return null;
        }

        return get_object_vars($attributes);
    }

    /**
     * @param  array<array-key, mixed>  $data
     *
     * @phpstan-assert-if-true array{values?: list<string>, min?: string, max?: string, text?: string} $data
     */
    private function validateAttributeFilter(ValidationValidator $validator, string $id, string $type, array $data): bool
    {
        $rules = $this->attributeRules($type, array_key_exists('values', $data));
        $check = Validator::make($data, $rules);
        $keys = array_filter(array_keys($rules), fn ($key) => ! str_contains($key, '.'));
        if ($check->fails() || array_diff(array_keys($data), $keys) !== []) {
            $validator->errors()->add('attributes.'.$id, 'Некорректный тип, формат или размер фильтра.');

            return false;
        }
        if ($this->hasReversedBounds($type, $data)) {
            $validator->errors()->add('attributes.'.$id, 'Верхняя граница должна быть не меньше нижней.');

            return false;
        }

        return true;
    }

    /** @param array<array-key, mixed> $data */
    private function hasReversedBounds(string $type, array $data): bool
    {
        if (! isset($data['min'], $data['max']) || ! is_string($data['min']) || ! is_string($data['max'])) {
            return false;
        }

        return $type === 'date'
            ? $data['min'] > $data['max']
            : BigDecimal::of($data['min'])->isGreaterThan(BigDecimal::of($data['max']));
    }

    /** @return array<string, list<mixed>> */
    private function attributeRules(string $type, bool $hasValues): array
    {
        if ($hasValues || in_array($type, ['select', 'multiselect', 'boolean'], true)) {
            return $this->selectionRules($type);
        }

        return match ($type) {
            'integer', 'decimal', 'date' => $this->rangeRules($type),
            default => ['text' => ['required', 'string', 'max:200']],
        };
    }

    /** @return array<string, list<string>> */
    private function rangeRules(string $type): array
    {
        $format = match ($type) {
            'date' => 'date_format:Y-m-d',
            'integer' => 'regex:/^-?\d{1,16}$/',
            default => 'regex:/^-?\d{1,16}(?:\.\d{1,8})?$/',
        };

        return [
            'min' => ['required_without:max', 'filled', 'string', 'max:32', $format],
            'max' => ['required_without:min', 'filled', 'string', 'max:32', $format],
        ];
    }

    /** @return array<string, list<mixed>> */
    private function selectionRules(string $type): array
    {
        return [
            'values' => ['bail', 'required', 'array', 'list', 'min:1', 'max:50'],
            'values.*' => ['bail', 'required', 'string', 'max:'.CatalogAttributeOptionValue::maximumLength($type), function (string $attribute, mixed $value, \Closure $fail) use ($type): void {
                if (! is_string($value) || CatalogAttributeOptionValue::normalize($type, $value) === null) {
                    $fail('Некорректное значение характеристики.');
                }
            }],
        ];
    }
}
