<?php

namespace App\Queries;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Page;
use App\Models\Product;
use App\Models\ProductCollection;
use App\Support\SeoRedirectPath;
use Illuminate\Database\Eloquent\Builder;

final class SeoPublicPathQuery
{
    public function exists(string $path): bool
    {
        if ($path === '/catalog') {
            return true;
        }
        if (isset(SeoRedirectPath::FIXED_CMS_SLUGS[$path])) {
            return $this->pages()->where('published_slug', SeoRedirectPath::FIXED_CMS_SLUGS[$path])->exists();
        }
        if (! SeoRedirectPath::canBeStorefrontSource($path)) {
            return false;
        }
        $parts = explode('/', substr($path, 1));

        return match (count($parts)) {
            1 => $this->pages()->where('published_slug', $parts[0])->exists(),
            2 => match ($parts[0]) {
                'products' => $this->products()->where('slug', $parts[1])->exists(),
                'category' => $this->categories()->where('slug', $parts[1])->exists(),
                'brand' => $this->brands()->where('slug', $parts[1])->exists(),
                default => false,
            },
            3 => $parts[0] === 'collection' && ProductCollection::query()->published($parts[1])->where('slug', $parts[2])->exists(),
            default => false,
        };
    }

    /** @return Builder<Product> */
    public function products(): Builder
    {
        return Product::query()->where('is_active', true)
            ->whereHas('category', fn (Builder $query) => $query->where('is_active', true));
    }

    /** @return Builder<Category> */
    public function categories(): Builder
    {
        return Category::query()->where('is_active', true);
    }

    /** @return Builder<Brand> */
    public function brands(): Builder
    {
        return Brand::query()->where('is_active', true);
    }

    /** @return Builder<Page> */
    public function pages(): Builder
    {
        return Page::query()->where('is_published', true)->whereNotNull('published_snapshot');
    }
}
