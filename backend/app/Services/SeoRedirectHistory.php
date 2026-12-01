<?php

namespace App\Services;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Page;
use App\Models\Product;
use App\Models\ProductCollection;
use App\Models\SeoRedirectAlias;
use App\Models\Slider;
use App\Support\SeoRedirectPath;

final class SeoRedirectHistory
{
    public function record(string $sourcePath, Product|Category|Brand|ProductCollection|Page|Slider $owner): void
    {
        $validSource = $owner instanceof Slider
            ? SeoRedirectPath::isLocal($sourcePath) && str_starts_with($sourcePath, SeoRedirectPath::SLIDER_API_PREFIX)
            : SeoRedirectPath::canBeStorefrontSource($sourcePath);
        if (! $validSource) {
            return;
        }

        $column = match (true) {
            $owner instanceof Product => 'product_id',
            $owner instanceof Category => 'category_id',
            $owner instanceof Brand => 'brand_id',
            $owner instanceof ProductCollection => 'product_collection_id',
            $owner instanceof Page => 'page_id',
            $owner instanceof Slider => 'slider_id',
        };
        $owners = array_fill_keys(['product_id', 'category_id', 'brand_id', 'product_collection_id', 'page_id', 'slider_id'], null);
        $owners[$column] = $owner->id;

        // A reused path belongs to the last public owner that moved away from it.
        SeoRedirectAlias::query()->upsert([['source_path' => $sourcePath, ...$owners]], ['source_path'], array_keys($owners));
    }
}
