<?php

namespace App\Services;

use App\Enums\AdminUserStatus;
use App\Models\User;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AdminAuthenticationService
{
    public function __construct(private readonly AuditLogService $auditLogService) {}

    public function login(string $email, string $password): User
    {
        $user = User::query()
            ->where('email', strtolower($email))
            ->first();

        if ($user === null
            || $user->getRawOriginal('status') !== AdminUserStatus::Active->value
            || ! Hash::check($password, $user->password)) {
            throw new AuthenticationException;
        }

        $user->forceFill(['last_login_at' => now()])->save();
        $this->auditLogService->record($user, 'auth.login', $user);

        return $user;
    }

    public function recordLogout(User $user): void
    {
        $this->auditLogService->record($user, 'auth.logout', $user);
    }

    public function sendPasswordResetLink(string $email): void
    {
        $email = strtolower($email);
        $user = User::query()->where('email', $email)->first();

        if ($user === null || $user->getRawOriginal('status') !== AdminUserStatus::Active->value) {
            return;
        }

        Password::sendResetLink(['email' => $email]);
    }

    public function resetPassword(string $email, string $password, string $passwordConfirmation, string $token): void
    {
        $email = strtolower($email);
        $user = User::query()->where('email', $email)->first();

        if ($user === null || $user->getRawOriginal('status') !== AdminUserStatus::Active->value) {
            $this->throwInvalidPasswordReset();
        }

        $status = Password::reset([
            'email' => $email,
            'password' => $password,
            'password_confirmation' => $passwordConfirmation,
            'token' => $token,
        ], function (User $user, string $password): void {
            DB::transaction(function () use ($user, $password): void {
                $user->forceFill([
                    'password' => $password,
                    'remember_token' => Str::random(60),
                ])->save();

                DB::table('sessions')->where('user_id', $user->getKey())->delete();
                $this->auditLogService->record($user, 'auth.password-reset.completed', $user);
            });
        });

        if ($status !== Password::PASSWORD_RESET) {
            $this->throwInvalidPasswordReset();
        }
    }

    /** @param array<string, mixed> $attributes */
    public function updateProfile(User $user, #[\SensitiveParameter] array $attributes, #[\SensitiveParameter] string $currentPassword = ''): User
    {
        return DB::transaction(function () use ($user, $attributes, $currentPassword): User {
            $user = User::query()->whereKey($user->id)->lockForUpdate()->firstOrFail();
            $passwordChanged = array_key_exists('password', $attributes);
            $emailChanged = ($attributes['email'] ?? $user->email) !== $user->email;

            if ($emailChanged || $passwordChanged) {
                $this->confirmCurrentPassword($user, $currentPassword);
            }

            $before = $this->auditLogService->capture($user);
            $user->fill($attributes);
            $fields = array_keys(array_diff_key($user->getDirty(), ['remember_token' => true]));
            $changedFields = array_values(array_diff($fields, ['password']));

            if ($passwordChanged) {
                $user->forceFill(['remember_token' => Str::random(60)]);
            }

            $user->save();

            if ($passwordChanged) {
                DB::table('sessions')->where('user_id', $user->getKey())->delete();
            }

            $this->auditLogService->recordUpdated($user, 'auth.profile.updated', $user, $before, [
                'fields' => $fields,
                'changed_fields' => $changedFields,
                'credentials_changed' => $passwordChanged,
            ]);

            return $user->load('roles.permissions');
        });
    }

    private function confirmCurrentPassword(User $user, #[\SensitiveParameter] string $currentPassword): void
    {
        if ($currentPassword === '') {
            throw ValidationException::withMessages(['current_password' => [__('validation.current_password_required')]]);
        }

        if (! Hash::check($currentPassword, $user->password)) {
            throw ValidationException::withMessages(['current_password' => [__('validation.current_password')]]);
        }
    }

    private function throwInvalidPasswordReset(): never
    {
        throw ValidationException::withMessages([
            'token' => ['The password reset token is invalid or has expired.'],
        ]);
    }
}
