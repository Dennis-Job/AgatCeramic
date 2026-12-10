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
use Symfony\Component\HttpFoundation\Cookie;
use Tests\TestCase;

class AdminUserManagementTest extends TestCase
{
    use RefreshDatabase;

    public function test_super_admin_can_create_list_update_and_delete_an_employee(): void
    {
        $actor = $this->superAdmin();
        $role = Role::query()->where('slug', 'analyst')->sole();

        $created = $this->actingAs($actor)
            ->withoutMiddleware(ValidateCsrfToken::class)
            ->postJson('/api/v1/admin/users', [
                'name' => 'Analyst User',
                'email' => 'analyst@example.test',
                'password' => 'long-enough-password',
                'password_confirmation' => 'long-enough-password',
                'status' => 'active',
                'role_ids' => [$role->id],
            ])
            ->assertCreated()
            ->assertJsonPath('data.email', 'analyst@example.test')
            ->assertJsonPath('data.roles.0.slug', 'analyst');

        $employeeId = $created->json('data.id');

        $this->actingAs($actor)
            ->getJson('/api/v1/admin/users?search=analyst')
            ->assertOk()
            ->assertJsonPath('data.0.id', $employeeId);

        $this->actingAs($actor)
            ->withoutMiddleware(ValidateCsrfToken::class)
            ->patchJson("/api/v1/admin/users/{$employeeId}", ['status' => 'blocked'])
            ->assertOk()
            ->assertJsonPath('data.status', 'blocked');

        $this->actingAs($actor)
            ->withoutMiddleware(ValidateCsrfToken::class)
            ->deleteJson("/api/v1/admin/users/{$employeeId}")
            ->assertNoContent();

        $this->assertDatabaseMissing('users', ['id' => $employeeId]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'admin-user.deleted', 'entity_id' => $employeeId]);
    }

    public function test_administrator_can_view_but_cannot_manage_employees(): void
    {
        $actor = $this->userWithRole('administrator');
        $employee = User::factory()->create();

        $this->actingAs($actor)->getJson('/api/v1/admin/users')->assertOk();
        $this->actingAs($actor)->patchJson("/api/v1/admin/users/{$employee->id}", ['status' => 'blocked'])->assertForbidden();
    }

    public function test_admin_user_list_supports_every_documented_filter_and_pagination(): void
    {
        $actor = $this->superAdmin();
        $matching = User::factory()->blocked()->create([
            'name' => 'Filter Employee',
            'email' => 'filter@example.test',
        ]);
        User::factory()->create(['name' => 'Другой сотрудник']);

        foreach (['FILTER EMPLOYEE', 'FILTER@EXAMPLE.TEST'] as $search) {
            $this->actingAs($actor)->getJson('/api/v1/admin/users?search='.rawurlencode($search))
                ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $matching->id);
        }

        $this->actingAs($actor)->getJson('/api/v1/admin/users?status=blocked')
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $matching->id);
        $this->actingAs($actor)->getJson('/api/v1/admin/users?per_page=1')
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('meta.per_page', 1);
    }

    public function test_last_active_super_admin_cannot_be_blocked_or_deleted(): void
    {
        $actor = $this->superAdmin();

        $this->actingAs($actor)
            ->patchJson("/api/v1/admin/users/{$actor->id}", ['status' => AdminUserStatus::Blocked->value])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['status'], 'error.details');
        $this->actingAs($actor)
            ->deleteJson("/api/v1/admin/users/{$actor->id}")
            ->assertUnprocessable()
            ->assertJsonPath('error.details.user.0', 'Нельзя удалить собственную учётную запись.');
    }

    public function test_last_active_super_admin_cannot_remove_their_role(): void
    {
        $actor = $this->superAdmin();
        $superAdmin = Role::query()->where('slug', 'super-admin')->sole();
        $analyst = Role::query()->where('slug', 'analyst')->sole();
        $blocked = User::factory()->blocked()->create();
        $blocked->roles()->attach($superAdmin);

        $this->actingAs($actor)->patchJson("/api/v1/admin/users/{$actor->id}", ['role_ids' => [$analyst->id]])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['role_ids'], 'error.details');

        $this->assertSame([$superAdmin->id], $actor->roles()->pluck('roles.id')->all());
    }

    public function test_super_admin_can_block_and_delete_another_super_admin(): void
    {
        $actor = $this->superAdmin();
        $employee = User::factory()->create();
        $employee->roles()->attach(Role::query()->where('slug', 'super-admin')->sole());
        $path = "/api/v1/admin/users/{$employee->id}";

        $this->actingAs($actor)->patchJson($path, ['status' => AdminUserStatus::Blocked->value])
            ->assertOk()->assertJsonPath('data.status', AdminUserStatus::Blocked->value);
        $this->patchJson($path, ['status' => AdminUserStatus::Active->value])->assertOk();
        $this->deleteJson($path)->assertNoContent();

        $this->assertDatabaseMissing('users', ['id' => $employee->id]);
    }

    public function test_changing_an_employee_password_revokes_their_sessions(): void
    {
        $actor = $this->superAdmin();
        $employee = User::factory()->create();
        $this->app['db']->table('sessions')->insert([
            'id' => 'employee-session',
            'user_id' => $employee->id,
            'ip_address' => '127.0.0.1',
            'user_agent' => 'PHPUnit',
            'payload' => 'payload',
            'last_activity' => now()->timestamp,
        ]);

        $this->actingAs($actor)
            ->withoutMiddleware(ValidateCsrfToken::class)
            ->patchJson("/api/v1/admin/users/{$employee->id}", [
                'password' => 'new-secure-password',
                'password_confirmation' => 'new-secure-password',
            ])
            ->assertOk();

        $this->assertDatabaseMissing('sessions', ['id' => 'employee-session']);
    }

    public function test_blocking_an_employee_revokes_all_of_their_sessions_even_after_unblocking(): void
    {
        $this->useDatabaseSessionCookies();
        $actor = $this->superAdmin();
        $employee = User::factory()->create();
        $actorCookie = $this->loginInNewSession($actor);
        $employeeCookie = $this->loginInNewSession($employee);
        $otherEmployeeCookie = $this->loginInNewSession($employee);
        $sessions = DB::table('sessions')->where('user_id', $employee->id)->get();
        self::assertCount(2, $sessions);
        $path = "/api/v1/admin/users/{$employee->id}";

        $this->useSessionCookie($employeeCookie)->getJson('/api/v1/admin/auth/me')
            ->assertOk()->assertJsonPath('data.id', $employee->id);
        $this->useSessionCookie($actorCookie)->patchJson($path, ['status' => 'blocked'])->assertOk();

        $this->assertDatabaseMissing('sessions', ['user_id' => $employee->id]);
        $this->useSessionCookie($otherEmployeeCookie)->getJson('/api/v1/admin/auth/me')->assertUnauthorized();

        // Simulate session data surviving revocation in a different store or a late login write.
        foreach ($sessions as $session) {
            DB::table('sessions')->updateOrInsert(['id' => $session->id], (array) $session);
        }
        $this->useSessionCookie($employeeCookie)->getJson('/api/v1/admin/auth/me')->assertForbidden();
        $this->useSessionCookie($actorCookie)->patchJson($path, ['status' => 'active'])->assertOk();

        $this->useSessionCookie($employeeCookie)->getJson('/api/v1/admin/auth/me')->assertUnauthorized();
        $this->useSessionCookie($otherEmployeeCookie)->getJson('/api/v1/admin/auth/me')->assertUnauthorized();

        $newCookie = $this->loginInNewSession($employee);
        $this->useSessionCookie($actorCookie)->patchJson($path, ['status' => 'active'])->assertOk();
        $this->useSessionCookie($newCookie)->getJson('/api/v1/admin/auth/me')
            ->assertOk()->assertJsonPath('data.id', $employee->id);
    }

    public function test_unblocking_an_employee_blocked_before_session_revocation_does_not_restore_their_session(): void
    {
        $this->useDatabaseSessionCookies();
        $actor = $this->superAdmin();
        $employee = User::factory()->create();
        $actorCookie = $this->loginInNewSession($actor);
        $employeeCookie = $this->loginInNewSession($employee);
        // A pre-upgrade session has an authenticated user but no session version.
        $session = $this->app['session.store'];
        $session->forget('admin_session_version');
        $session->save();
        $this->useSessionCookie($employeeCookie)->getJson('/api/v1/admin/auth/me')->assertOk();

        $employee->update(['status' => AdminUserStatus::Blocked]);
        $this->useSessionCookie($actorCookie)
            ->patchJson("/api/v1/admin/users/{$employee->id}", ['status' => 'active'])->assertOk();

        $this->useSessionCookie($employeeCookie)->getJson('/api/v1/admin/auth/me')->assertUnauthorized();
    }

    public function test_administrator_is_logged_out_after_changing_their_own_password(): void
    {
        $actor = $this->superAdmin();

        $this->actingAs($actor)
            ->withoutMiddleware(ValidateCsrfToken::class)
            ->patchJson("/api/v1/admin/users/{$actor->id}", [
                'password' => 'new-secure-password',
                'password_confirmation' => 'new-secure-password',
            ])
            ->assertOk();

        $this->assertGuest('web');
    }

    private function superAdmin(): User
    {
        return $this->userWithRole('super-admin');
    }

    private function useDatabaseSessionCookies(): void
    {
        config(['session.driver' => 'database', 'session.lottery' => [0, 100], 'sanctum.stateful' => ['localhost:5173']]);
        $this->withHeader('Origin', 'http://localhost:5173')->withCredentials()
            ->withoutMiddleware(ValidateCsrfToken::class);
    }

    private function loginInNewSession(User $user): Cookie
    {
        $cookie = $this->useSessionCookie()->postJson('/api/v1/admin/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertNoContent()->getCookie(config('session.cookie'), false);

        self::assertNotNull($cookie);

        return $cookie;
    }

    private function useSessionCookie(?Cookie $cookie = null): static
    {
        $this->app['auth']->forgetGuards();
        $this->app->forgetInstance('auth.driver');
        $this->app['session']->forgetDrivers();
        $this->app->forgetInstance('session.store');

        return $this->withUnencryptedCookie(config('session.cookie'), $cookie?->getValue() ?? '');
    }

    private function userWithRole(string $slug): User
    {
        $this->seed(RoleSeeder::class);
        $this->seed(PermissionSeeder::class);
        $user = User::factory()->create();
        $user->roles()->attach(Role::query()->where('slug', $slug)->sole());

        return $user;
    }
}
