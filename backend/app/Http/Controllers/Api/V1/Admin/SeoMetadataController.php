<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\SeoEntityType;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\ListSeoItemsRequest;
use App\Http\Requests\Api\V1\Admin\ReplaceSeoMetadataRequest;
use App\Http\Resources\AdminSeoEntityDetailResource;
use App\Http\Resources\AdminSeoEntityResource;
use App\Http\Resources\MediaResource;
use App\Queries\AdminSeoQuery;
use App\Services\SeoMetadataManagementService;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class SeoMetadataController extends Controller
{
    public function index(ListSeoItemsRequest $request, SeoEntityType $type, AdminSeoQuery $query): AnonymousResourceCollection
    {
        return AdminSeoEntityResource::collection($query->entities($type, $request->string('search')->value(), $request->integer('per_page', 25)));
    }

    public function show(SeoEntityType $type, string $id, AdminSeoQuery $query): AdminSeoEntityDetailResource
    {
        $entity = $query->entity($type, $this->entityId($id));

        return new AdminSeoEntityDetailResource($entity, $query->defaults($type, $entity));
    }

    public function update(ReplaceSeoMetadataRequest $request, SeoEntityType $type, string $id, SeoMetadataManagementService $service, AdminSeoQuery $query): AdminSeoEntityDetailResource
    {
        $actor = $request->user();
        abort_if($actor === null, 401);

        $entity = $service->replace($actor, $type, $this->entityId($id), $request->fields());

        return new AdminSeoEntityDetailResource($entity, $query->defaults($type, $entity));
    }

    public function images(ListSeoItemsRequest $request, AdminSeoQuery $query): AnonymousResourceCollection
    {
        return MediaResource::collection($query->images($request->string('search')->value(), $request->integer('per_page', 25)));
    }

    private function entityId(string $id): int
    {
        $parsed = filter_var($id, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        abort_if($parsed === false, 404);

        return $parsed;
    }
}
