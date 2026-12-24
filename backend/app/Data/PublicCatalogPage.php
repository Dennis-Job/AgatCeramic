<?php

namespace App\Data;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Collection;

final readonly class PublicCatalogPage
{
    /**
     * @param  Collection<int, Category>  $categories
     * @param  Collection<int, Brand>  $brands
     * @param  LengthAwarePaginator<int, Product>  $products
     */
    public function __construct(
        public ?Category $activeCategory,
        public Collection $categories,
        public Collection $brands,
        public PublicCatalogContext $context,
        public LengthAwarePaginator $products,
    ) {}
}
