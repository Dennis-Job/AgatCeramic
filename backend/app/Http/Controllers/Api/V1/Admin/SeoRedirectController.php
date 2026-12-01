<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\ListSeoRedirectsRequest;
use App\Http\Requests\Api\V1\Admin\SaveSeoRedirectRequest;
use App\Http\Resources\SeoRedirectResource;
use App\Models\SeoRedirect;
use App\Queries\AdminSeoRedirectQuery;
use App\Services\SeoRedirectManagementService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;

class SeoRedirectController extends Controller
{
    public function index(ListSeoRedirectsRequest $request, AdminSeoRedirectQuery $query): AnonymousResourceCollection
    {
        return SeoRedirectResource::collection($query->listing($request->integer('page', 1)));
    }

    public function store(SaveSeoRedirectRequest $request, SeoRedirectManagementService $service): SeoRedirectResource
    {
        $actor = $request->user();
        abort_if($actor === null, 401);

        return new SeoRedirectResource($service->save($actor, $request->string('source_path')->value(), $request->string('target_path')->value()));
    }

    public function update(SaveSeoRedirectRequest $request, SeoRedirect $seoRedirect, SeoRedirectManagementService $service): SeoRedirectResource
    {
        $actor = $request->user();
        abort_if($actor === null, 401);

        return new SeoRedirectResource($service->save($actor, $request->string('source_path')->value(), $request->string('target_path')->value(), $seoRedirect));
    }

    public function destroy(Request $request, SeoRedirect $seoRedirect, SeoRedirectManagementService $service): Response
    {
        $actor = $request->user();
        abort_if($actor === null, 401);
        $service->delete($actor, $seoRedirect);

        return response()->noContent();
    }
}
