<?php

namespace App\Queries;

use App\Models\Category;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

class PublicCategoryQuery
{
    public function get(string $slug): Category
    {
        return $this->active()->where('slug', $slug)->with('seoMetadata.ogImage')->firstOrFail();
    }

    /** @return LengthAwarePaginator<int, Category> */
    public function listing(int $page): LengthAwarePaginator
    {
        return $this->active()->withAggregate('seoMetadata as canonical_path', 'canonical_path')
            ->withAggregate('seoMetadata as robots', 'robots')
            ->orderBy('name')->orderBy('id')->paginate(25, page: $page)->withQueryString();
    }

    /** @return Builder<Category> */
    private function active(): Builder
    {
        return Category::query()->where('is_active', true)->with('image');
    }
}
