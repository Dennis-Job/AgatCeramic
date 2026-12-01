<?php

namespace App\Queries;

use App\Models\ProductCollection;
use App\Models\SeoRedirect;
use App\Models\SeoRedirectAlias;
use App\Models\Slider;
use App\Support\SeoRedirectPath;

final class SeoRedirectQuery
{
    public function __construct(private readonly SeoPublicPathQuery $publicPaths) {}

    public function resolve(string $source): ?string
    {
        if (! SeoRedirectPath::canBeStorefrontSource($source)) {
            return null;
        }
        $rule = SeoRedirect::query()->where('source_path', $source)->first();
        $alias = SeoRedirectAlias::query()->where('source_path', $source)->first();
        if (($rule === null && $alias === null) || $this->publicPaths->exists($source)) {
            return null;
        }

        $target = $rule !== null && $this->publicPaths->exists($rule->target_path)
            ? $rule->target_path
            : $this->aliasDestination($alias);

        return $target !== $source ? $target : null;
    }

    public function resolveSlider(string $slug): ?string
    {
        $source = SeoRedirectPath::SLIDER_API_PREFIX.$slug;
        if (! SeoRedirectPath::isLocal($source)) {
            return null;
        }
        $alias = SeoRedirectAlias::query()->where('source_path', $source)->whereNotNull('slider_id')->first();
        $target = $alias === null ? null : Slider::query()->where('is_published', true)->find($alias->slider_id)?->slug;

        $destination = $target === null ? null : SeoRedirectPath::SLIDER_API_PREFIX.$target;

        return $destination !== null && $destination !== $source && SeoRedirectPath::isLocal($destination) ? $destination : null;
    }

    private function aliasDestination(?SeoRedirectAlias $alias): ?string
    {
        if ($alias === null) {
            return null;
        }
        $target = match (true) {
            $alias->product_id !== null => $this->path('/products/', $this->publicPaths->products()->find($alias->product_id)?->slug),
            $alias->category_id !== null => $this->path('/category/', $this->publicPaths->categories()->find($alias->category_id)?->slug),
            $alias->brand_id !== null => $this->path('/brand/', $this->publicPaths->brands()->find($alias->brand_id)?->slug),
            $alias->product_collection_id !== null => $this->collectionPath($alias->product_collection_id),
            $alias->page_id !== null => $this->path('/', $this->publicPaths->pages()->find($alias->page_id)?->published_slug),
            default => null,
        };

        return $target !== null && (SeoRedirectPath::canBeStorefrontSource($target)
            || isset(SeoRedirectPath::FIXED_CMS_SLUGS[$target])) ? $target : null;
    }

    private function path(string $prefix, ?string $slug): ?string
    {
        return $slug === null ? null : $prefix.$slug;
    }

    private function collectionPath(int $id): ?string
    {
        $collection = ProductCollection::query()->published()->with('brand')->find($id);
        $brand = $collection?->brand;

        return $collection !== null && $brand?->is_active === true ? '/collection/'.$brand->slug.'/'.$collection->slug : null;
    }
}
