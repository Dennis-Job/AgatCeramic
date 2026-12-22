<?php

namespace App\Queries;

use App\Models\Brand;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;

class PublicBrandQuery
{
    public function get(string $slug): Brand
    {
        return Brand::query()->where('slug', $slug)->where('is_active', true)->with(['logo', 'cover', 'seoMetadata.ogImage'])->firstOrFail();
    }

    /** @return LengthAwarePaginator<int, Brand> */
    public function listing(): LengthAwarePaginator
    {
        return Brand::query()->where('is_active', true)->with('logo')
            ->withAggregate('seoMetadata as canonical_path', 'canonical_path')
            ->withAggregate('seoMetadata as robots', 'robots')
            ->orderBy('name')->orderBy('id')->paginate(25)->withQueryString();
    }
}
