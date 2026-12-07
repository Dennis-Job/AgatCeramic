<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\ContactRequest;
use App\Models\Order;
use App\Queries\ContactRequestQuery;
use App\Queries\OrderQuery;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

class NotificationCountsController extends Controller
{
    public function __invoke(OrderQuery $orders, ContactRequestQuery $contacts): JsonResponse
    {
        $counts = [];
        if (Gate::allows('viewAny', Order::class)) {
            $counts['orders'] = $orders->countNew();
        }
        if (Gate::allows('viewAny', ContactRequest::class)) {
            $counts['contacts'] = $contacts->countNew();
        }

        abort_if($counts === [], 403);

        return response()->json(['data' => $counts])->header('Cache-Control', 'private, no-store');
    }
}
