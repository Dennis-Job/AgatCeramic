<?php

namespace App\Data;

use App\Models\Brand;
use App\Models\Category;

final readonly class PublicCatalogContext
{
    /**
     * @param  array{brand: Brand|null, total: int, categories: list<array{category: Category, product_count: int}>}  $navigation
     * @param  array<string, mixed>|null  $filters
     */
    public function __construct(
        public array $navigation,
        public ?array $filters,
    ) {}
}
