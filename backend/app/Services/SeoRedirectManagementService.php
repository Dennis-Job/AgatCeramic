<?php

namespace App\Services;

use App\Models\SeoRedirect;
use App\Models\User;
use App\Queries\SeoPublicPathQuery;
use App\Support\SeoRedirectPath;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class SeoRedirectManagementService
{
    public function __construct(private readonly SeoPublicPathQuery $publicPaths, private readonly AuditLogService $audit) {}

    public function save(User $actor, string $source, string $target, ?SeoRedirect $redirect = null): SeoRedirect
    {
        if (! SeoRedirectPath::canBeStorefrontSource($source) || $this->publicPaths->exists($source)) {
            throw ValidationException::withMessages(['source_path' => 'Исходный адрес занят или зарезервирован.']);
        }
        if ($source === $target || ! $this->publicPaths->exists($target)) {
            throw ValidationException::withMessages(['target_path' => 'Укажите адрес доступной страницы витрины.']);
        }

        try {
            return DB::transaction(function () use ($actor, $source, $target, $redirect): SeoRedirect {
                $attributes = ['source_path' => $source, 'target_path' => $target];
                if ($redirect === null) {
                    $redirect = SeoRedirect::query()->create($attributes);
                    $this->audit->record($actor, 'seo-redirect.created', $redirect);
                } else {
                    $redirect = SeoRedirect::query()->lockForUpdate()->findOrFail($redirect->id);
                    $before = $this->audit->capture($redirect);
                    $redirect->update($attributes);
                    $this->audit->recordUpdated($actor, 'seo-redirect.updated', $redirect, $before);
                }

                return $redirect;
            });
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['source_path' => 'Для исходного адреса уже задано перенаправление.']);
        }
    }

    public function delete(User $actor, SeoRedirect $redirect): void
    {
        DB::transaction(function () use ($actor, $redirect): void {
            $redirect = SeoRedirect::query()->lockForUpdate()->findOrFail($redirect->id);
            $this->audit->record($actor, 'seo-redirect.deleted', $redirect);
            $redirect->delete();
        });
    }
}
