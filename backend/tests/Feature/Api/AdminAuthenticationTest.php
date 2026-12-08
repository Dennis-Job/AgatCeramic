<?php

namespace Tests\Feature\Api;

use App\Enums\AdminUserStatus;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class AdminAuthenticationTest extends TestCase
{
    use RefreshDatabase;

    public function test_active_admin_can_login_and_read_the_current_user(): void
    {
        $user = User::factory()->create([
            'email' => 'admin@example.test',
            'last_login_at' => null,
        ]);

        $this->fromAdminSpa()
            ->withoutMiddleware(ValidateCsrfToken::class)
            ->postJson('/api/v1/admin/auth/login', [
                'email' => 'ADMIN@example.test',
                'password' => 'password',
            ])
            ->assertNoContent();

        $this->assertNotNull($user->fresh()->last_login_at);

        $this->fromAdminSpa()
            ->getJson('/api/v1/admin/auth/me')
            ->assertOk()
            ->assertJsonPath('data.id', $user->id)
            ->assertJsonPath('data.email', $user->email)
            ->assertJsonPath('data.status', AdminUserStatus::Active->value)
            ->assertJsonMissingPath('data.password');
    }

    public function test_login_rejects_invalid_credentials_with_the_standard_api_error(): void
    {
        User::factory()->create(['email' => 'admin@example.test']);

        $this->fromAdminSpa()
            ->withoutMiddleware(ValidateCsrfToken::class)
            ->postJson('/api/v1/admin/auth/login', [
                'email' => 'admin@example.test',
                'password' => 'incorrect-password',
            ])
            ->assertUnauthorized()
            ->assertJsonPath('error.code', 'unauthenticated');
    }

    public function test_blocked_admin_cannot_login(): void
    {
        User::factory()->blocked()->create(['email' => 'blocked@example.test']);

        $this->fromAdminSpa()
            ->withoutMiddleware(ValidateCsrfToken::class)
            ->postJson('/api/v1/admin/auth/login', [
                'email' => 'blocked@example.test',
                'password' => 'password',
            ])
            ->assertUnauthorized()
            ->assertJsonPath('error.code', 'unauthenticated');
    }

    public function test_blocked_admin_session_cannot_access_protected_routes(): void
    {
        $user = User::factory()->create(['email' => 'admin@example.test']);

        $this->fromAdminSpa()
            ->withoutMiddleware(ValidateCsrfToken::class)
            ->postJson('/api/v1/admin/auth/login', [
                'email' => $user->email,
                'password' => 'password',
            ])
            ->assertNoContent();

        $user->update(['status' => AdminUserStatus::Blocked]);

        $this->fromAdminSpa()
            ->getJson('/api/v1/admin/auth/me')
            ->assertForbidden()
            ->assertJsonPath('error.code', 'forbidden');
    }

    public function test_logout_invalidates_the_administrator_session(): void
    {
        $user = User::factory()->create(['email' => 'admin@example.test']);

        $this->fromAdminSpa()
            ->withoutMiddleware(ValidateCsrfToken::class)
            ->postJson('/api/v1/admin/auth/login', [
                'email' => $user->email,
                'password' => 'password',
            ])
            ->assertNoContent();

        $this->fromAdminSpa()
            ->withoutMiddleware(ValidateCsrfToken::class)
            ->postJson('/api/v1/admin/auth/logout')
            ->assertNoContent();

        $this->assertGuest('web');
    }

    public function test_login_is_rate_limited(): void
    {
        $email = 'rate-limited-'.Str::uuid().'@example.test';
        User::factory()->create(['email' => $email]);

        foreach (range(1, 5) as $attempt) {
            $this->fromAdminSpa()
                ->withoutMiddleware(ValidateCsrfToken::class)
                ->postJson('/api/v1/admin/auth/login', [
                    'email' => $email,
                    'password' => 'incorrect-password',
                ])
                ->assertUnauthorized();
        }

        $this->fromAdminSpa()
            ->withoutMiddleware(ValidateCsrfToken::class)
            ->postJson('/api/v1/admin/auth/login', [
                'email' => $email,
                'password' => 'incorrect-password',
            ])
            ->assertTooManyRequests();
    }

    public function test_protected_admin_route_requires_authentication(): void
    {
        $this->getJson('/api/v1/admin/auth/me')
            ->assertUnauthorized()
            ->assertJsonPath('error.code', 'unauthenticated');
    }

    public function test_current_admin_response_contains_effective_permissions(): void
    {
        $this->seed(RoleSeeder::class);
        $this->seed(PermissionSeeder::class);
        $user = User::factory()->create();
        $user->roles()->attach(Role::query()->where('slug', 'analyst')->sole());

        $this->actingAs($user)
            ->getJson('/api/v1/admin/auth/me')
            ->assertOk()
            ->assertJsonPath('data.permissions.0', 'analytics.view');
    }

    public function test_administrator_can_update_their_own_profile_without_employee_management_permission(): void
    {
        $this->seed(RoleSeeder::class);
        $this->seed(PermissionSeeder::class);
        $user = User::factory()->create(['email' => 'analyst@example.test']);
        $user->roles()->attach(Role::query()->where('slug', 'analyst')->sole());

        $this->actingAs($user)
            ->withoutMiddleware(ValidateCsrfToken::class)
            ->patchJson('/api/v1/admin/auth/me', [
                'name' => 'Updated Analyst',
                'email' => ' ANALYST@example.test ',
            ])
            ->assertOk()
            ->assertJsonPath('data.name', 'Updated Analyst')
            ->assertJsonPath('data.email', 'analyst@example.test');

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'auth.profile.updated',
            'actor_id' => $user->id,
            'entity_id' => $user->id,
        ]);
    }

    /** @return array<string, array{array<string, string>, array<string, string>}> */
    public static function unconfirmedCredentialChanges(): array
    {
        $email = ['email' => 'updated@example.test'];
        $password = ['password' => 'new-secure-password', 'password_confirmation' => 'new-secure-password'];

        return [
            'email without confirmation' => [$email, []],
            'email with wrong confirmation' => [$email, ['current_password' => 'incorrect-password']],
            'password without confirmation' => [$password, []],
            'password with wrong confirmation' => [$password, ['current_password' => 'incorrect-password']],
            'both credentials with wrong confirmation' => [$email + $password, ['current_password' => 'incorrect-password']],
        ];
    }

    /**
     * @param  array<string, string>  $changes
     * @param  array<string, string>  $confirmation
     */
    #[DataProvider('unconfirmedCredentialChanges')]
    public function test_unconfirmed_credential_changes_do_not_update_any_profile_fields(array $changes, array $confirmation): void
    {
        $user = User::factory()->create(['email' => 'analyst@example.test']);

        $this->actingAs($user)
            ->patchJson('/api/v1/admin/auth/me', $changes + $confirmation + ['name' => 'Updated Analyst'])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'validation_failed')
            ->assertJsonStructure(['error' => ['details' => ['current_password']]]);

        $this->assertAuthenticatedAs($user, 'web');
        $this->assertDatabaseHas('users', [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'password' => $user->password,
            'remember_token' => $user->remember_token,
        ]);
        $this->assertDatabaseCount('audit_logs', 0);
    }

    public function test_confirmed_email_change_keeps_the_session_and_requires_confirmation_again_for_another_change(): void
    {
        $user = User::factory()->create(['password' => ' password with spaces ']);

        $this->actingAs($user)
            ->patchJson('/api/v1/admin/auth/me', [
                'email' => 'UPDATED@example.test',
                'current_password' => ' password with spaces ',
            ])
            ->assertOk()
            ->assertJsonPath('data.email', 'updated@example.test')
            ->assertJsonMissingPath('data.current_password');

        $this->getJson('/api/v1/admin/auth/me')
            ->assertOk()
            ->assertJsonPath('data.id', $user->id);

        $this->patchJson('/api/v1/admin/auth/me', ['email' => 'again@example.test'])
            ->assertUnprocessable()
            ->assertJsonStructure(['error' => ['details' => ['current_password']]]);

        $this->assertSame('updated@example.test', $user->fresh()->email);
    }

    public function test_current_password_in_the_query_string_does_not_confirm_a_change(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->patchJson('/api/v1/admin/auth/me?current_password=password', ['email' => 'updated@example.test'])
            ->assertUnprocessable()
            ->assertJsonStructure(['error' => ['details' => ['current_password']]]);

        $this->assertSame($user->email, $user->fresh()->email);
    }

    public function test_repeated_wrong_current_passwords_are_rate_limited_without_blocking_name_edits(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user);

        foreach (range(1, 5) as $attempt) {
            $this->patchJson('/api/v1/admin/auth/me', [
                'email' => 'updated@example.test',
                'current_password' => 'incorrect-password',
            ])->assertUnprocessable();
        }

        $this->patchJson('/api/v1/admin/auth/me', [
            'email' => 'updated@example.test',
            'current_password' => 'password',
        ])->assertTooManyRequests()->assertHeader('Retry-After');

        $this->patchJson('/api/v1/admin/auth/me', ['name' => 'Updated Analyst'])->assertOk();
        $this->assertSame($user->email, $user->fresh()->email);

        $this->travel(61)->seconds();
        $this->patchJson('/api/v1/admin/auth/me', [
            'email' => 'updated@example.test',
            'current_password' => 'password',
        ])->assertOk();
    }

    public function test_confirmation_checks_the_latest_password_in_storage(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user);
        User::query()->whereKey($user->id)->firstOrFail()->update(['password' => 'rotated-password']);

        $this->patchJson('/api/v1/admin/auth/me', [
            'email' => 'updated@example.test',
            'current_password' => 'password',
        ])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['current_password']]]);

        $this->assertSame($user->email, $user->fresh()->email);
    }

    public function test_administrator_is_logged_out_after_changing_their_own_profile_password(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();
        DB::table('sessions')->insert([
            ['id' => 'other-device', 'user_id' => $user->id, 'payload' => '', 'last_activity' => now()->timestamp],
            ['id' => 'another-admin', 'user_id' => $otherUser->id, 'payload' => '', 'last_activity' => now()->timestamp],
        ]);

        $this->actingAs($user)
            ->withoutMiddleware(ValidateCsrfToken::class)
            ->patchJson('/api/v1/admin/auth/me', [
                'current_password' => 'password',
                'password' => 'new-secure-password',
                'password_confirmation' => 'new-secure-password',
            ])
            ->assertOk();

        $this->assertGuest('web');
        $this->assertTrue(Hash::check('new-secure-password', $user->fresh()->password));
        $this->assertDatabaseMissing('sessions', ['id' => 'other-device']);
        $this->assertDatabaseHas('sessions', ['id' => 'another-admin']);
    }

    public function test_validation_errors_are_localized_in_russian(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->patchJson('/api/v1/admin/auth/me', [
                'password' => 'new-secure-password',
                'password_confirmation' => 'different-password',
            ])
            ->assertUnprocessable()
            ->assertJsonPath('error.details.password.0', 'Поле пароль не совпадает с подтверждением.');
    }

    private function fromAdminSpa(): static
    {
        return $this->withHeader('Origin', 'http://localhost:5173');
    }
}
