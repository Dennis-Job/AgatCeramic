<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Exceptions\CategoryAssignmentsConflict;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\ReplaceCategoryAssignmentsRequest;
use App\Http\Requests\Api\V1\Admin\ReplaceCategoryAttributeGroupsRequest;
use App\Http\Requests\Api\V1\Admin\ReplaceCategoryAttributesRequest;
use App\Http\Resources\Catalog\AttributeGroupResource;
use App\Http\Resources\Catalog\AttributeResource;
use App\Http\Responses\ApiErrorResponse;
use App\Models\Category;
use App\Services\CategoryAttributeManagementService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\Response;

class CategoryAttributeController extends Controller
{
    public function __construct(private readonly CategoryAttributeManagementService $managementService) {}

    public function assignments(Category $category): JsonResponse
    {
        Gate::authorize('view', $category);

        return response()->json(['data' => $this->managementService->snapshot($category)]);
    }

    public function replaceAssignments(ReplaceCategoryAssignmentsRequest $request, Category $category): JsonResponse
    {
        Gate::authorize('update', $category);

        try {
            $snapshot = $this->managementService->replaceAssignments(
                $this->authenticatedAdmin($request),
                $category,
                $request->attributeGroups(),
                $request->categoryAttributes(),
                $request->string('revision')->toString(),
            );
        } catch (CategoryAssignmentsConflict) {
            return ApiErrorResponse::make('category_assignments_conflict', 'Назначения категории изменились. Загрузите их заново.', Response::HTTP_CONFLICT);
        }

        return response()->json(['data' => $snapshot]);
    }

    public function index(Category $category): mixed
    {
        Gate::authorize('view', $category);

        return AttributeResource::collection($category->attributes()->with('options')->get());
    }

    public function replace(ReplaceCategoryAttributesRequest $request, Category $category): mixed
    {
        Gate::authorize('update', $category);

        return AttributeResource::collection(
            $this->managementService->replace($this->authenticatedAdmin($request), $category, $request->categoryAttributes())
                ->attributes,
        );
    }

    public function groups(Category $category): mixed
    {
        Gate::authorize('view', $category);

        return AttributeGroupResource::collection($category->attributeGroups()->get());
    }

    public function replaceGroups(ReplaceCategoryAttributeGroupsRequest $request, Category $category): mixed
    {
        Gate::authorize('update', $category);

        return AttributeGroupResource::collection($this->managementService->replaceGroups($this->authenticatedAdmin($request), $category, $request->attributeGroups())->attributeGroups);
    }
}
