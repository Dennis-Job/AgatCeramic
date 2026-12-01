<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\OrderAnalyticsRequest;
use App\Queries\OrderAnalyticsQuery;
use Illuminate\Http\JsonResponse;

class OrderAnalyticsController extends Controller
{
    public function __invoke(OrderAnalyticsRequest $request, OrderAnalyticsQuery $analytics): JsonResponse
    {
        return response()->json(['data' => $analytics->forPeriod($request->period())]);
    }
}
