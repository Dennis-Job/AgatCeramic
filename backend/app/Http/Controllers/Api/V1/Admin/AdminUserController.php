<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\ListAdminUsersRequest;
use App\Http\Requests\Api\V1\Admin\StoreAdminUserRequest;
use App\Http\Requests\Api\V1\Admin\UpdateAdminUserRequest;
use App\Http\Resources\AdminRoleResource;
use App\Http\Resources\AdminUserResource;
use App\Models\User;
use App\Queries\AdminUserQuery;
use App\Services\AdminUserManagementService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\Response;

class AdminUserController extends Controller
{
    public function __construct(
        private readonly AdminUserManagementService $managementService,
        private readonly AdminUserQuery $users,
    ) {}

    public function index(ListAdminUsersRequest $request): AnonymousResourceCollection
    {
        Gate::authorize('viewAny', User::class);

        return AdminUserResource::collection(
            $this->users->paginate($this->authenticatedAdmin($request), $request->validated(), $request->integer('per_page', 20)),
        );
    }

    public function store(StoreAdminUserRequest $request): JsonResponse
    {
        Gate::authorize('create', User::class);

        $admin = $this->authenticatedAdmin($request);
        $employee = $this->managementService->create($admin, $request->validated());

        return (new AdminUserResource($this->users->prepare($admin, $employee)))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    public function show(Request $request, User $user): AdminUserResource
    {
        Gate::authorize('view', $user);

        return new AdminUserResource($this->users->prepare($this->authenticatedAdmin($request), $user));
    }

    public function update(UpdateAdminUserRequest $request, User $user): AdminUserResource
    {
        Gate::authorize('update', $user);

        $attributes = $request->validated();
        $admin = $this->authenticatedAdmin($request);
        $updatedUser = $this->managementService->update($admin, $user, $attributes);

        if (array_key_exists('password', $attributes) && $admin->is($user)) {
            Auth::guard('web')->logout();
            if ($request->hasSession()) {
                $request->session()->invalidate();
                $request->session()->regenerateToken();
            }
        }

        return new AdminUserResource($this->users->prepare($admin, $updatedUser));
    }

    public function destroy(Request $request, User $user): Response
    {
        Gate::authorize('delete', $user);
        $this->managementService->delete($this->authenticatedAdmin($request), $user);

        return response()->noContent();
    }

    public function roles(Request $request): AnonymousResourceCollection
    {
        Gate::authorize('viewAny', User::class);

        return AdminRoleResource::collection($this->users->assignableRoles($this->authenticatedAdmin($request)));
    }
}
