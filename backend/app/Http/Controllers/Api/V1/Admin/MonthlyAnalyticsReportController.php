<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\CalendarMonthRequest;
use App\Queries\MonthlyAnalyticsReportQuery;
use Illuminate\Http\JsonResponse;

class MonthlyAnalyticsReportController extends Controller
{
    public function __invoke(CalendarMonthRequest $request, MonthlyAnalyticsReportQuery $report): JsonResponse
    {
        return response()->json(['data' => $report->forMonth($request->month())]);
    }
}
