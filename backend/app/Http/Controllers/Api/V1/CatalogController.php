<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\PublicCatalogRequest;
use App\Http\Requests\Api\V1\PublicCatalogScopeRequest;
use App\Http\Resources\PublicCatalogBrandLogoResource;
use App\Http\Resources\PublicCatalogBrandResource;
use App\Http\Resources\PublicCatalogCategoryResource;
use App\Http\Resources\PublicCatalogNavigationResource;
use App\Http\Resources\PublicCatalogProductResource;
use App\Http\Resources\SeoMetadataData;
use App\Queries\PublicCatalogNavigationQuery;
use App\Queries\PublicCatalogQuery;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class CatalogController extends Controller
{
    public function index(PublicCatalogRequest $request, PublicCatalogQuery $query, PublicCatalogNavigationQuery $navigation): AnonymousResourceCollection
    {
        $filters = $request->validated();
        $attributeDefinitions = $request->attributeDefinitions();
        $categorySlug = $filters['category'] ?? null;
        $category = $query->activeCategory(is_string($categorySlug) ? $categorySlug : null);
        $additional = [
            'meta' => ['active_category' => $category === null ? null : [
                'slug' => $category->slug, 'seo' => SeoMetadataData::forPublic($category->seoMetadata),
            ]],
            'categories' => PublicCatalogCategoryResource::collection($query->categories())->resolve($request),
            'brand_navigation' => PublicCatalogBrandResource::collection($query->brandNavigation())->resolve($request),
            'category_navigation' => $this->categoryNavigation($navigation, $filters)->resolve($request),
        ];
        if ($request->boolean('include_filters')) {
            $additional['filters'] = $query->filters($filters, $attributeDefinitions);
        }

        return PublicCatalogProductResource::collection($query->products($filters, $request->attributeFilters()))->additional($additional);
    }

    public function filterOptions(PublicCatalogScopeRequest $request, PublicCatalogQuery $query, PublicCatalogNavigationQuery $navigation): JsonResponse
    {
        $scope = $request->validated();

        return response()->json([
            'filters' => $query->filters($scope),
            'category_navigation' => $this->categoryNavigation($navigation, $scope)->resolve($request),
        ]);
    }

    public function brandNavigation(PublicCatalogQuery $query): AnonymousResourceCollection
    {
        return PublicCatalogBrandLogoResource::collection($query->brandNavigationWithLogos());
    }

    /** @param array<string, mixed> $scope */
    private function categoryNavigation(PublicCatalogNavigationQuery $navigation, array $scope): PublicCatalogNavigationResource
    {
        $brand = $scope['brand'] ?? null;
        $collectionSlug = $scope['collection_slug'] ?? null;

        return new PublicCatalogNavigationResource($navigation->forBrand(
            is_string($brand) ? $brand : null,
            is_string($collectionSlug) ? $collectionSlug : null,
        ));
    }
}
