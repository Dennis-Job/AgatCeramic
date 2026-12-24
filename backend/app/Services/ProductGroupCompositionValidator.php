<?php

namespace App\Services;

use App\Models\Attribute;
use App\Models\Product;
use App\Models\ProductGroup;
use App\Models\ProductGroupMember;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Validation\ValidationException;

/** @phpstan-type ValuesByProduct array<int, array<int, mixed>> */
final class ProductGroupCompositionValidator
{
    /**
     * The caller owns the transaction: locks must remain held through composition sync.
     * Manual edits, workbook preflight/execution and attribute edits share these rules.
     *
     * @param  list<int>  $axisIds
     * @param  list<int>  $productIds
     * @param  list<int>  $individualIds
     */
    public function validate(ProductGroup $group, array $axisIds, array $productIds, array $individualIds): void
    {
        $products = $this->lockProducts($productIds);
        $this->assertCompatibleProducts($group, $products, $productIds);
        $this->lockAndValidateAxes($axisIds);
        $categoryAttributes = $this->categoryAttributes($products->firstOrFail());
        $categoryAttributeIds = array_values($categoryAttributes->map(fn (Attribute $attribute): int => $attribute->id)->all());
        $this->assertAttributeRoles($axisIds, $individualIds, $categoryAttributeIds);
        $valuesByProduct = $this->valuesByProduct($products);
        $this->assertAxisValues($products, $axisIds, $valuesByProduct);
        $sharedIds = array_values(array_diff($categoryAttributeIds, $axisIds, $individualIds));
        $this->assertSharedValues($products, $sharedIds, $categoryAttributes, $valuesByProduct);
    }

    /** @param list<int> $productIds
     * @return Collection<int, Product>
     */
    private function lockProducts(array $productIds): Collection
    {
        $products = Product::query()->whereKey($productIds)->orderBy('id')->lockForUpdate()
            ->with('attributeValues')->get();
        if ($products->count() !== count($productIds) || $products->count() < 2) {
            throw ValidationException::withMessages(['product_ids' => ['В группе вариантов должно быть не менее двух доступных товаров.']]);
        }

        return $products;
    }

    /** @param Collection<int, Product> $products
     * @param  list<int>  $productIds
     */
    private function assertCompatibleProducts(ProductGroup $group, Collection $products, array $productIds): void
    {
        $first = $products->firstOrFail();
        if ($products->contains(fn (Product $product): bool => $product->category_id !== $first->category_id || $product->brand_id !== $first->brand_id)) {
            throw ValidationException::withMessages(['product_ids' => ['Все товары группы должны относиться к одной категории и одному бренду.']]);
        }

        $conflict = ProductGroupMember::query()->whereIn('product_id', $productIds)
            ->where('product_group_id', '!=', $group->id)->exists();
        if ($conflict) {
            throw ValidationException::withMessages(['product_ids' => ['Товар может входить только в одну группу вариантов.']]);
        }
    }

    /** @param list<int> $axisIds */
    private function lockAndValidateAxes(array $axisIds): void
    {
        $axes = Attribute::query()->whereKey($axisIds)->orderBy('id')->lockForUpdate()->get();
        if ($axes->count() !== count($axisIds) || $axes->contains(fn (Attribute $attribute): bool => $attribute->slug === 'kollektsiya' || in_array($attribute->type, ['text', 'multiselect'], true))) {
            throw ValidationException::withMessages(['axis_attribute_ids' => ['Осями могут быть только существующие скалярные характеристики; текст и множественный выбор не поддерживаются.']]);
        }
    }

    /** @return Collection<int, Attribute> */
    private function categoryAttributes(Product $product): Collection
    {
        $category = $product->category;
        if ($category === null) {
            throw ValidationException::withMessages(['product_ids' => ['Не удалось определить категорию товаров группы.']]);
        }

        return $category->attributes()->where('attributes.slug', '!=', 'kollektsiya')->get(['attributes.id', 'attributes.name']);
    }

    /** @param list<int> $axisIds
     * @param  list<int>  $individualIds
     * @param  list<int>  $categoryAttributeIds
     */
    private function assertAttributeRoles(array $axisIds, array $individualIds, array $categoryAttributeIds): void
    {
        if (array_diff($axisIds, $categoryAttributeIds) !== []) {
            throw ValidationException::withMessages(['axis_attribute_ids' => ['Каждая ось должна быть назначена категории товаров.']]);
        }
        if (count($individualIds) > 20 || count($individualIds) !== count(array_unique($individualIds))
            || array_intersect($axisIds, $individualIds) !== [] || array_diff($individualIds, $categoryAttributeIds) !== []) {
            throw ValidationException::withMessages([
                'individual_attribute_ids' => ['Укажите до двадцати неповторяющихся характеристик категории, не используемых для выбора варианта.'],
            ]);
        }
    }

    /** @param Collection<int, Product> $products
     * @return ValuesByProduct
     */
    private function valuesByProduct(Collection $products): array
    {
        $valuesByProduct = [];
        foreach ($products as $product) {
            $values = [];
            foreach ($product->attributeValues as $value) {
                $values[$value->attribute_id] = $value->value;
            }
            $valuesByProduct[$product->id] = $values;
        }

        return $valuesByProduct;
    }

    /** @param Collection<int, Product> $products
     * @param  list<int>  $axisIds
     * @param  ValuesByProduct  $valuesByProduct
     */
    private function assertAxisValues(Collection $products, array $axisIds, array $valuesByProduct): void
    {
        foreach ($products as $product) {
            if (array_diff($axisIds, array_keys($valuesByProduct[$product->id])) !== []) {
                throw ValidationException::withMessages(['product_ids' => ["У товара {$product->id} не заполнено значение одной или нескольких осей группы."]]);
            }
        }
    }

    /** @param Collection<int, Product> $products
     * @param  list<int>  $sharedIds
     * @param  Collection<int, Attribute>  $categoryAttributes
     * @param  ValuesByProduct  $valuesByProduct
     */
    private function assertSharedValues(Collection $products, array $sharedIds, Collection $categoryAttributes, array $valuesByProduct): void
    {
        $first = $products->firstOrFail();
        foreach ($sharedIds as $attributeId) {
            $expected = $this->canonical($valuesByProduct[$first->id][$attributeId] ?? null);
            foreach ($products->skip(1) as $product) {
                if ($this->canonical($valuesByProduct[$product->id][$attributeId] ?? null) !== $expected) {
                    $attribute = $categoryAttributes->firstWhere('id', $attributeId);
                    $attributeName = $attribute instanceof Attribute ? $attribute->name : "ID {$attributeId}";
                    throw ValidationException::withMessages([
                        'product_ids' => ["Значение общей характеристики «{$attributeName}» должно совпадать у всех товаров группы."],
                    ]);
                }
            }
        }
    }

    private function canonical(mixed $value): string
    {
        return json_encode($value, JSON_THROW_ON_ERROR);
    }
}
