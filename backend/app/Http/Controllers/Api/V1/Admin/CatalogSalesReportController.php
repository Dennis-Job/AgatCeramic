<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\CatalogSalesReportRequest;
use App\Queries\CatalogSalesReportQuery;
use Illuminate\Http\JsonResponse;

class CatalogSalesReportController extends Controller
{
    public function __invoke(CatalogSalesReportRequest $request, CatalogSalesReportQuery $report): JsonResponse
    {
        return response()->json(['data' => $report->forMonth($request->month(), $request->dimension(), $request->page())]);
    }
}
