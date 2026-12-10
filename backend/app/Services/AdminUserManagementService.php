<?php

namespace App\Services;

use App\Enums\AdminUserStatus;
use App\Models\Role;
use App\Models\User;
use App\Policies\EmployeeDelegation;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class AdminUserManagementService
{
    public function __construct(private readonly AuditLogService $auditLogService) {}

    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): User
    {
        return DB::transaction(function () use ($actor, $attributes): User {
            $roleIds = $this->roleIds($attributes['role_ids'] ?? []);
            $users = $this->lockUsers($actor);
            $this->lockRolesAndAuthorizeMutation($users->find($actor->id), null, $roleIds);
            unset($attributes['role_ids']);
            $user = User::query()->create($attributes);
            $user->roles()->sync($roleIds);
            $this->auditLogService->record($actor, 'admin-user.created', $user, [
                'status' => $user->getRawOriginal('status'),
                'role_ids' => $roleIds,
            ]);

            return $user->load('roles');
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, User $user, array $attributes): User
    {
        return DB::transaction(function () use ($actor, $user, $attributes): User {
            $users = $this->lockUsers($actor, $user);
            $user = $users->findOrFail($user->id);
            $roleIds = array_key_exists('role_ids', $attributes) ? $this->roleIds($attributes['role_ids']) : null;
            $lockedSubjectRoles = $this->lockRolesAndAuthorizeMutation($users->find($actor->id), $user, $roleIds);
            $this->ensureNotBlockingSelf($actor, $user, $attributes);
            $willBeActive = ($attributes['status'] ?? $user->getRawOriginal('status')) === AdminUserStatus::Active->value;
            $this->ensureActiveSuperAdminRemains($user, $lockedSubjectRoles, $willBeActive, $roleIds);
            $before = $this->auditLogService->capture($user);
            $passwordChanged = array_key_exists('password', $attributes);
            unset($attributes['role_ids']);
            $user->fill($attributes);
            $fields = array_values(array_intersect(['name', 'email', 'password'], array_keys($user->getDirty())));
            $statusChanged = $user->isDirty('status');
            if ($statusChanged) {
                // Unblocking must also revoke legacy sessions issued before version tracking.
                $user->admin_session_version++;
            }
            $user->save();

            if ($passwordChanged || ($statusChanged && ! $willBeActive)) {
                DB::table('sessions')->where('user_id', $user->getKey())->delete();
            }

            if ($roleIds !== null) {
                $user->roles()->sync($roleIds);
            }

            $this->auditLogService->recordUpdated($actor, 'admin-user.updated', $user, $before, [
                'status' => $user->getRawOriginal('status'),
                'role_ids' => $user->roles()->pluck('roles.id')->all(),
                'fields' => $fields,
            ]);

            return $user->load('roles');
        });
    }

    public function delete(User $actor, User $user): void
    {
        DB::transaction(function () use ($actor, $user): void {
            $users = $this->lockUsers($actor, $user);
            $user = $users->findOrFail($user->id);
            $lockedSubjectRoles = $this->lockRolesAndAuthorizeMutation($users->find($actor->id), $user, null);
            if ($actor->is($user)) {
                throw ValidationException::withMessages(['user' => ['Нельзя удалить собственную учётную запись.']]);
            }
            $this->ensureActiveSuperAdminRemains($user, $lockedSubjectRoles, false, null);
            $this->auditLogService->record($actor, 'admin-user.deleted', $user, [
                'status' => $user->getRawOriginal('status'),
                'role_ids' => $user->roles()->pluck('roles.id')->all(),
            ]);
            $user->delete();
        });
    }

    /** @return Collection<int, User> */
    private function lockUsers(User $actor, ?User $subject = null): Collection
    {
        return User::query()->whereKey([$actor->id, $subject->id ?? $actor->id])->orderBy('id')
            ->lockForUpdate()->with('roles:id')->get();
    }

    /**
     * @param  list<int>|null  $roleIds
     * @return Collection<int, Role>
     */
    private function lockRolesAndAuthorizeMutation(?User $actor, ?User $subject, ?array $roleIds): Collection
    {
        if ($actor === null || $actor->getRawOriginal('status') !== AdminUserStatus::Active->value) {
            throw new AuthorizationException;
        }

        $actorRoleIds = $actor->roles->modelKeys();
        $subjectRoleIds = $subject?->roles->modelKeys() ?? [];
        // Role writes lock the same rows before changing permissions or deleting a role.
        $roles = Role::query()->whereKey([...$actorRoleIds, ...$subjectRoleIds, ...($roleIds ?? [])])
            ->orderBy('id')->lockForUpdate()->with('permissions:id,code')->get();
        $lockedSubjectRoles = $roles->only($subjectRoleIds);
        $delegation = new EmployeeDelegation($roles->only($actorRoleIds));

        if (! $delegation->canManage()
            || ($subject !== null && ! $delegation->canUpdate($lockedSubjectRoles, $actor->is($subject)))) {
            throw new AuthorizationException;
        }

        if ($roleIds !== null) {
            $assignedRoles = $roles->only($roleIds);
            if ($assignedRoles->count() !== count(array_unique($roleIds))) {
                throw ValidationException::withMessages(['role_ids' => ['Одна или несколько ролей больше недоступны.']]);
            }
            if (! $assignedRoles->every($delegation->canAssign(...))) {
                throw new AuthorizationException;
            }
        }

        return $lockedSubjectRoles;
    }

    /** @param array<string, mixed> $attributes */
    private function ensureNotBlockingSelf(User $actor, User $user, array $attributes): void
    {
        if ($actor->is($user) && ($attributes['status'] ?? null) === AdminUserStatus::Blocked->value) {
            throw ValidationException::withMessages(['status' => ['Нельзя заблокировать собственную учётную запись.']]);
        }
    }

    /**
     * @param  Collection<int, Role>  $lockedSubjectRoles
     * @param  list<int>|null  $roleIds
     */
    private function ensureActiveSuperAdminRemains(User $user, Collection $lockedSubjectRoles, bool $willBeActive, ?array $roleIds): void
    {
        // Every reduction locks this role before checking the other active members at READ COMMITTED.
        $superAdminRole = $lockedSubjectRoles->firstWhere('slug', 'super-admin');
        if ($superAdminRole === null || $user->getRawOriginal('status') !== AdminUserStatus::Active->value
            || ($willBeActive && ($roleIds === null || in_array($superAdminRole->id, $roleIds, true)))) {
            return;
        }

        $anotherActiveSuperAdmin = $superAdminRole->users()
            ->where('users.status', AdminUserStatus::Active->value)
            ->where('users.id', '<>', $user->id)
            ->exists();

        if (! $anotherActiveSuperAdmin) {
            throw ValidationException::withMessages(['role_ids' => ['В системе должен остаться хотя бы один активный Супер Администратор.']]);
        }
    }

    /** @return list<int> */
    private function roleIds(mixed $roleIds): array
    {
        if (! is_array($roleIds) || ! array_is_list($roleIds) || ! collect($roleIds)->every(static fn (mixed $roleId): bool => is_int($roleId))) {
            throw ValidationException::withMessages(['role_ids' => ['Role identifiers must be an integer list.']]);
        }

        $normalized = [];
        foreach ($roleIds as $roleId) {
            if (! is_int($roleId)) {
                throw ValidationException::withMessages(['role_ids' => ['Role identifiers must be integers.']]);
            }
            $normalized[] = $roleId;
        }

        return $normalized;
    }
}
