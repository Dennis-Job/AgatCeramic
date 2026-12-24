<?php

namespace App\Http\Resources;

use App\Data\PublicCatalogPage;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\ResourceCollection;

class PublicCatalogCollection extends ResourceCollection
{
    public $collects = PublicCatalogProductResource::class;

    public function __construct(private readonly PublicCatalogPage $page)
    {
        parent::__construct($page->products);
    }

    /** @return array<string, mixed> */
    #[\Override]
    public function with(Request $request): array
    {
        $category = $this->page->activeCategory;

        return [
            'meta' => ['active_category' => $category === null ? null : [
                'slug' => $category->slug, 'seo' => SeoMetadataData::forPublic($category->seoMetadata),
            ]],
            'categories' => PublicCatalogCategoryResource::collection($this->page->categories)->resolve($request),
            'brand_navigation' => PublicCatalogBrandResource::collection($this->page->brands)->resolve($request),
            ...(new PublicCatalogContextResource($this->page->context))->toArray($request),
        ];
    }
}
