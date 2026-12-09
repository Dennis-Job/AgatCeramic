<?php

use App\Http\Middleware\EnsureActiveAdmin;
use App\Http\Middleware\PreventAdminResponseCaching;
use App\Http\Middleware\ProtectContentPreviewResponse;
use App\Http\Responses\ApiErrorResponse;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->prepend(PreventAdminResponseCaching::class);
        $middleware->statefulApi();
        // These anonymous, rate-limited forms never authorize actions using a session.
        $middleware->validateCsrfTokens(except: ['api/v1/callback-requests', 'api/v1/partner-requests']);
        $middleware->api(prepend: [ProtectContentPreviewResponse::class]);
        $middleware->throttleApi('api');
        $middleware->alias([
            'active_admin' => EnsureActiveAdmin::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->report(static function (QueryException $exception): bool {
            $sqlState = $exception->errorInfo[0] ?? null;
            // Both the SQL bindings and the driver's error detail can contain customer data.
            Log::error('Database query failed.', [
                'exception_type' => $exception::class,
                'sqlstate' => is_string($sqlState) && preg_match('/\A[A-Z0-9]{5}\z/', $sqlState) === 1 ? $sqlState : null,
            ]);

            return false;
        });

        $isApiV1Request = static fn (Request $request): bool => $request->is('api/v1')
            || $request->is('api/v1/*');

        $exceptions->render(function (ValidationException $exception, Request $request) use ($isApiV1Request) {
            if (! $isApiV1Request($request)) {
                return null;
            }

            return ApiErrorResponse::make(
                'validation_failed',
                'Переданные данные не прошли проверку.',
                $exception->status,
                $exception->errors(),
            );
        });

        $exceptions->render(function (AuthenticationException $exception, Request $request) use ($isApiV1Request) {
            return $isApiV1Request($request) ? ApiErrorResponse::fromStatus(401) : null;
        });

        $exceptions->render(function (AuthorizationException $exception, Request $request) use ($isApiV1Request) {
            return $isApiV1Request($request) ? ApiErrorResponse::fromStatus(403) : null;
        });

        $exceptions->render(function (HttpExceptionInterface $exception, Request $request) use ($isApiV1Request) {
            return $isApiV1Request($request)
                ? ApiErrorResponse::fromStatus($exception->getStatusCode())->withHeaders($exception->getHeaders())
                : null;
        });

        $exceptions->render(function (Throwable $exception, Request $request) use ($isApiV1Request) {
            return $isApiV1Request($request)
                ? ApiErrorResponse::make('internal_server_error', 'Произошла непредвиденная ошибка.', 500)
                : null;
        });

        $exceptions->respond(static function (Response $response, Throwable $exception, Request $request): Response {
            if ($request->is('api/v1/cart')) {
                $response->headers->set('Cache-Control', 'private, no-store');
            }

            return $response;
        });
    })->create();
