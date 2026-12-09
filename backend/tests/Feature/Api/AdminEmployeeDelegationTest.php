<?php

namespace Tests\Feature\Api;

use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminEmployeeDelegationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([RoleSeeder::class, PermissionSeeder::class]);
    }

    public function test_delegated_manager_can_create_update_and_delete_employees_within_scope(): void
    {
        $actor = $this->delegate();
        $analyst = $this->role('analyst');
        $catalog = $this->role('catalog-manager');
        $this->actingAs($actor)->getJson('/api/v1/admin/users/roles')->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonFragment(['slug' => 'analyst'])
            ->assertJsonFragment(['slug' => 'catalog-manager']);

        $id = $this->postJson('/api/v1/admin/users', $this->createPayload([$analyst->id]))
            ->assertCreated()->assertJsonPath('data.can_update', true)
            ->assertJsonPath('data.can_delete', true)->json('data.id');

        $this->patchJson("/api/v1/admin/users/{$id}", ['role_ids' => [$analyst->id, $catalog->id]])
            ->assertOk()->assertJsonCount(2, 'data.roles');
        $this->deleteJson("/api/v1/admin/users/{$id}")->assertNoContent();
    }

    public function test_protected_and_out_of_scope_employees_are_visible_without_mutation_capabilities(): void
    {
        $actor = $this->delegate();
        $administrator = $this->role('administrator');
        $superAdmin = $this->role('super-admin');
        $administrator->permissions()->sync($this->role('analyst')->permissions()->pluck('permissions.id'));
        $superAdmin->permissions()->detach();
        $subjects = [
            $actor,
            $this->employeeWithRoles($this->delegatedRole()),
            $this->employeeWithRoles($administrator),
            $this->employeeWithRoles($superAdmin),
            $this->employeeWithRoles($this->role('analyst'), $this->role('order-manager')),
        ];
        $this->actingAs($actor);

        $list = collect($this->getJson('/api/v1/admin/users')->assertOk()->json('data'))->keyBy('id');
        foreach ($subjects as $subject) {
            $this->assertFalse($list[$subject->id]['can_update']);
            $this->assertFalse($list[$subject->id]['can_delete']);
            $path = "/api/v1/admin/users/{$subject->id}";
            $this->getJson($path)->assertOk()->assertJsonPath('data.can_update', false)
                ->assertJsonPath('data.can_delete', false);
            $this->patchJson($path, ['name' => 'Other name'])->assertForbidden();
            $this->deleteJson($path)->assertForbidden();
        }
    }

    public function test_role_assignments_respect_the_same_scope_as_the_catalogue(): void
    {
        $actor = $this->delegate();
        $analyst = $this->role('analyst');
        $employee = $this->employeeWithRoles($analyst);
        $this->actingAs($actor);

        foreach ([$this->role('order-manager'), $this->role('administrator'), $this->role('super-admin'), $this->delegatedRole()] as $role) {
            $ids = [$analyst->id, $role->id];
            $this->postJson('/api/v1/admin/users', $this->createPayload($ids))->assertForbidden();
            $this->putJson("/api/v1/admin/users/{$employee->id}", ['role_ids' => $ids])->assertForbidden();
        }

        $this->assertDatabaseMissing('users', ['email' => 'staff-member@example.test']);
        $this->assertSame([$analyst->id], $employee->roles()->get()->modelKeys());
    }

    public function test_viewer_has_no_assignable_roles_and_super_admin_has_full_catalogue(): void
    {
        $admin = $this->employeeWithRoles($this->role('administrator'));
        $this->actingAs($admin)->getJson('/api/v1/admin/users/roles')->assertOk()->assertJsonCount(0, 'data');

        $super = $this->employeeWithRoles($this->role('super-admin'));
        $this->actingAs($super)->getJson('/api/v1/admin/users/roles')->assertOk()->assertJsonCount(7, 'data');
        $this->getJson("/api/v1/admin/users/{$super->id}")->assertOk()
            ->assertJsonPath('data.can_update', true)->assertJsonPath('data.can_delete', false);
        $this->getJson('/api/v1/admin/auth/me')->assertOk()
            ->assertJsonMissingPath('data.can_update')->assertJsonMissingPath('data.can_delete');
    }

    private function role(string $slug): Role
    {
        return Role::query()->where('slug', $slug)->sole();
    }

    private function delegate(): User
    {
        return $this->employeeWithRoles($this->delegatedRole(), $this->role('analyst'), $this->role('catalog-manager'));
    }

    private function delegatedRole(): Role
    {
        $role = Role::factory()->create();
        $role->permissions()->attach(Permission::query()->whereIn('code', ['admin-users.view', 'admin-users.manage'])->pluck('id'));

        return $role;
    }

    private function employeeWithRoles(Role ...$roles): User
    {
        $user = User::factory()->create();
        $user->roles()->attach(array_map(static fn (Role $role): int => $role->id, $roles));

        return $user;
    }

    /**
     * @param  list<int>  $roleIds
     * @return array<string, mixed>
     */
    private function createPayload(array $roleIds): array
    {
        return [
            'name' => 'Staff member',
            'email' => 'staff-member@example.test',
            'password' => 'local-test-password',
            'password_confirmation' => 'local-test-password',
            'status' => 'active',
            'role_ids' => $roleIds,
        ];
    }
}
