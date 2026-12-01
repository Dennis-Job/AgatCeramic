<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\OrderAnalyticsRequest;
use App\Queries\PaidSalesAnalyticsQuery;
use Illuminate\Http\JsonResponse;

class PaidSalesAnalyticsController extends Controller
{
    public function __invoke(OrderAnalyticsRequest $request, PaidSalesAnalyticsQuery $analytics): JsonResponse
    {
        return response()->json(['data' => $analytics->forPeriod($request->period())]);
    }
}
