<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\ListBrandsRequest;
use App\Http\Requests\Api\V1\Admin\StoreBrandRequest;
use App\Http\Requests\Api\V1\Admin\UpdateBrandRequest;
use App\Http\Resources\Catalog\BrandOptionResource;
use App\Http\Resources\Catalog\BrandResource;
use App\Models\Brand;
use App\Queries\BrandQuery;
use App\Services\BrandManagementService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\Response;

class BrandController extends Controller
{
    public function __construct(private readonly BrandManagementService $managementService) {}

    public function index(ListBrandsRequest $request, BrandQuery $query): AnonymousResourceCollection
    {
        return BrandResource::collection($query->paginate($request->string('search')->toString(), $request->integer('page', 1)));
    }

    public function options(BrandQuery $query): AnonymousResourceCollection
    {
        Gate::authorize('viewAny', Brand::class);

        return BrandOptionResource::collection($query->options());
    }

    public function store(StoreBrandRequest $request): JsonResponse
    {
        Gate::authorize('create', Brand::class);

        return (new BrandResource($this->managementService->create($this->authenticatedAdmin($request), $request->validated())))->response()->setStatusCode(Response::HTTP_CREATED);
    }

    public function show(Brand $brand): BrandResource
    {
        Gate::authorize('view', $brand);

        return new BrandResource($brand->load(['logo', 'cover', 'documents']));
    }

    public function update(UpdateBrandRequest $request, Brand $brand): BrandResource
    {
        Gate::authorize('update', $brand);

        return new BrandResource($this->managementService->update($this->authenticatedAdmin($request), $brand, $request->validated()));
    }

    public function destroy(Request $request, Brand $brand): Response
    {
        Gate::authorize('delete', $brand);
        $this->managementService->delete($this->authenticatedAdmin($request), $brand);

        return response()->noContent();
    }
}
