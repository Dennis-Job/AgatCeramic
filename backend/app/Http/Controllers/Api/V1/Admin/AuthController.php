<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\ForgotPasswordRequest;
use App\Http\Requests\Api\V1\Admin\LoginRequest;
use App\Http\Requests\Api\V1\Admin\ResetPasswordRequest;
use App\Http\Requests\Api\V1\Admin\UpdateCurrentAdminProfileRequest;
use App\Http\Resources\AdminUserResource;
use App\Models\User;
use App\Services\AdminAuthenticationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class AuthController extends Controller
{
    public function __construct(private readonly AdminAuthenticationService $authenticationService) {}

    public function login(LoginRequest $request): Response
    {
        $user = $this->authenticationService->login(
            $request->string('email')->toString(),
            $request->string('password')->toString(),
        );

        Auth::guard('web')->login($user);
        $request->session()->regenerate();
        $request->session()->put(User::ADMIN_SESSION_VERSION_KEY, $user->admin_session_version);

        return response()->noContent();
    }

    public function forgotPassword(ForgotPasswordRequest $request): Response
    {
        $this->authenticationService->sendPasswordResetLink($request->string('email')->toString());

        return response()->noContent();
    }

    public function resetPassword(ResetPasswordRequest $request): Response
    {
        $this->authenticationService->resetPassword(
            $request->string('email')->toString(),
            $request->string('password')->toString(),
            $request->string('password_confirmation')->toString(),
            $request->string('token')->toString(),
        );

        return response()->noContent();
    }

    public function me(Request $request): AdminUserResource
    {
        return new AdminUserResource($this->authenticatedAdmin($request)->load('roles.permissions'));
    }

    public function updateProfile(UpdateCurrentAdminProfileRequest $request): AdminUserResource
    {
        $attributes = $request->validated();
        unset($attributes['current_password']);
        $user = $this->authenticationService->updateProfile(
            $this->authenticatedAdmin($request),
            $attributes,
            $request->safe()->string('current_password')->toString(),
        );

        if (array_key_exists('password', $attributes)) {
            Auth::guard('web')->logout();
            if ($request->hasSession()) {
                $request->session()->invalidate();
                $request->session()->regenerateToken();
            }
        }

        return new AdminUserResource($user);
    }

    public function logout(Request $request): JsonResponse
    {
        $this->authenticationService->recordLogout($this->authenticatedAdmin($request));
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json(status: Response::HTTP_NO_CONTENT);
    }
}
