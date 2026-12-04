<?php

namespace App\Queries;

use App\Models\Attribute;
use App\Models\Product;
use App\Models\ProductGroup;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use UnexpectedValueException;

final class ProductGroupImportReferenceQuery
{
    private const BATCH_SIZE = 500;

    /** @return Collection<int, Attribute> */
    public function attributes(): Collection
    {
        return Attribute::query()->orderBy('name')->orderBy('id')->get(['id', 'name', 'slug', 'type']);
    }

    /** @param list<string> $codes
     * @return array<int|string, int>
     */
    public function groupIds(array $codes): array
    {
        return $this->idsByKey(ProductGroup::query(), 'code', $codes);
    }

    /** @param list<string> $skus
     * @return array<int|string, int>
     */
    public function productIds(array $skus): array
    {
        return $this->idsByKey(Product::query(), 'sku', $skus);
    }

    /**
     * @template TModel of Model
     *
     * @param  Builder<TModel>  $query
     * @param  list<string>  $keys
     * @return array<int|string, int>
     */
    private function idsByKey(Builder $query, string $column, array $keys): array
    {
        $ids = [];
        foreach (array_chunk(array_values(array_unique($keys)), self::BATCH_SIZE) as $batch) {
            foreach ((clone $query)->whereIn($column, $batch)->pluck('id', $column) as $key => $id) {
                if (! is_int($id) && ! (is_string($id) && ctype_digit($id))) {
                    throw new UnexpectedValueException('Ожидался числовой ID справочника импорта групп.');
                }
                $ids[$key] = (int) $id;
            }
        }

        return $ids;
    }
}
