<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\PublicCategoryListRequest;
use App\Http\Resources\PublicCategoryResource;
use App\Queries\PublicCategoryQuery;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class CategoryController extends Controller
{
    public function index(PublicCategoryListRequest $request, PublicCategoryQuery $categories): AnonymousResourceCollection
    {
        return PublicCategoryResource::collection($categories->listing($request->integer('page', 1)));
    }

    public function show(string $slug, PublicCategoryQuery $categories): PublicCategoryResource
    {
        return new PublicCategoryResource($categories->get($slug));
    }
}
