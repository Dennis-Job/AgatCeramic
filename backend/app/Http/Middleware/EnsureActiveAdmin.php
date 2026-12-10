<?php

namespace App\Http\Middleware;

use App\Enums\AdminUserStatus;
use App\Models\User;
use Closure;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureActiveAdmin
{
    /**
     * Require an active staff account and a current session version.
     *
     * @param  Closure(Request): Response  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user()?->fresh();

        if ($user === null || $user->getRawOriginal('status') !== AdminUserStatus::Active->value) {
            abort(Response::HTTP_FORBIDDEN);
        }

        if ($request->hasSession()
            && $request->session()->get(User::ADMIN_SESSION_VERSION_KEY, 0) !== $user->admin_session_version) {
            throw new AuthenticationException;
        }

        return $next($request);
    }
}
