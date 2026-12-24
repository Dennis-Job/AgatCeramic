<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\PublicCatalogRequest;
use App\Http\Requests\Api\V1\PublicCatalogScopeRequest;
use App\Http\Resources\PublicCatalogBrandLogoResource;
use App\Http\Resources\PublicCatalogCollection;
use App\Http\Resources\PublicCatalogContextResource;
use App\Queries\PublicCatalogPageQuery;
use App\Queries\PublicCatalogQuery;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class CatalogController extends Controller
{
    public function index(PublicCatalogRequest $request, PublicCatalogPageQuery $query): PublicCatalogCollection
    {
        return new PublicCatalogCollection($query->page(
            $request->validated(), $request->attributeFilters(), $request->attributeDefinitions(),
        ));
    }

    public function filterOptions(PublicCatalogScopeRequest $request, PublicCatalogPageQuery $query): PublicCatalogContextResource
    {
        return new PublicCatalogContextResource($query->filterOptions($request->validated()));
    }

    public function brandNavigation(PublicCatalogQuery $query): AnonymousResourceCollection
    {
        return PublicCatalogBrandLogoResource::collection($query->brandNavigationWithLogos());
    }
}
