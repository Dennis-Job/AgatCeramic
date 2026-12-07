<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\ResolveCartRequest;
use App\Http\Resources\CartResource;
use App\Services\CartItemManagementService;
use App\Services\GuestCartService;
use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpFoundation\Response;

class CartController extends Controller
{
    public function __construct(
        private readonly GuestCartService $guestCartService,
        private readonly CartItemManagementService $managementService,
    ) {}

    public function show(ResolveCartRequest $request): JsonResponse
    {
        $token = $request->cartToken();
        if ($token === null) {
            abort_unless($request->isMethod('GET') && config('cart.legacy_get_creates') === true, Response::HTTP_NOT_FOUND);

            return $this->createdCart(Response::HTTP_OK);
        }

        $resolved = $this->guestCartService->resolve($token);

        return (new CartResource(
            $resolved->cart,
            $resolved->token,
            $this->managementService->items($resolved->cart),
        ))->response()
            ->header('Cache-Control', 'private, no-store');
    }

    public function store(): JsonResponse
    {
        return $this->createdCart(Response::HTTP_CREATED);
    }

    private function createdCart(int $status): JsonResponse
    {
        $resolved = $this->guestCartService->create();

        return (new CartResource($resolved->cart, $resolved->token, []))->response()
            ->setStatusCode($status)
            ->header('Cache-Control', 'private, no-store');
    }
}
