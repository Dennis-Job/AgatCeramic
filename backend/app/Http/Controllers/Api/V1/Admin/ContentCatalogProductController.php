<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\ListContentCatalogProductsRequest;
use App\Http\Resources\ContentCatalogProductResource;
use App\Queries\ContentCatalogProductQuery;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class ContentCatalogProductController extends Controller
{
    public function index(ListContentCatalogProductsRequest $request, ContentCatalogProductQuery $query): AnonymousResourceCollection
    {
        $validated = $request->validated();
        /** @var list<int|string> $ids */
        $ids = $validated['ids'] ?? [];

        return ContentCatalogProductResource::collection($query->paginate(
            $request->string('search')->toString(),
            array_map(intval(...), $ids),
            $request->integer('per_page', $ids === [] ? 10 : 100),
        ));
    }
}
