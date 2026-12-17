<?php

namespace App\Queries;

use App\Models\Product;
use Illuminate\Pagination\LengthAwarePaginator;

class ContentCatalogProductQuery
{
    public function __construct(
        private readonly PublicCatalogQuery $publicCatalog,
        private readonly ProductQuery $products,
    ) {}

    /**
     * @param  list<int>  $ids
     * @return LengthAwarePaginator<int, Product>
     */
    public function paginate(string $search, array $ids, int $perPage): LengthAwarePaginator
    {
        $query = $this->publicCatalog->scope([]);
        if ($ids === []) {
            $this->products->applySearch($query, $search);
        } else {
            $query->whereKey($ids);
        }

        return $query->with('primaryImage')->orderBy('name')->orderBy('id')
            ->paginate($perPage)->withQueryString();
    }
}
