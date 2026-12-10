<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\SitemapEntryResource;
use App\Queries\PublicSitemapQuery;
use Illuminate\Http\JsonResponse;

class SitemapController extends Controller
{
    public function show(PublicSitemapQuery $sitemap): JsonResponse
    {
        return SitemapEntryResource::collection($sitemap->entries())->response()->header('Cache-Control', 'no-store');
    }
}
