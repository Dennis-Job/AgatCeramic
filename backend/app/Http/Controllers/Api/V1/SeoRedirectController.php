<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Queries\SeoRedirectQuery;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SeoRedirectController extends Controller
{
    public function show(Request $request, SeoRedirectQuery $query): JsonResponse
    {
        $path = $request->query('path');
        $target = is_string($path) ? $query->resolve($path) : null;
        abort_if($target === null, 404);

        return response()->json(['data' => ['target_path' => $target]], headers: ['Cache-Control' => 'no-store']);
    }
}
