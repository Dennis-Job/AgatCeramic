<?php

namespace App\Policies;

use App\Models\Permission;
use App\Models\Role;
use Illuminate\Database\Eloquent\Collection;

final class EmployeeDelegation
{
    public const MANAGE = 'admin-users.manage';

    private const PROTECTED_ROLE_SLUGS = ['administrator', 'super-admin'];

    /** @var list<string> */
    private readonly array $permissions;

    private readonly bool $superAdmin;

    /** @param Collection<int, Role> $actorRoles Roles with permissions loaded. */
    public function __construct(Collection $actorRoles)
    {
        $this->permissions = array_values($actorRoles->flatMap(self::permissionCodes(...))->unique()->all());
        $this->superAdmin = $actorRoles->contains(static fn (Role $role): bool => $role->is_system && $role->slug === 'super-admin');
    }

    public function canManage(): bool
    {
        return in_array(self::MANAGE, $this->permissions, true);
    }

    public function canAssign(Role $role): bool
    {
        if (! $this->canManage()) {
            return false;
        }

        $permissions = self::permissionCodes($role);

        return $this->superAdmin || (
            ! in_array($role->slug, self::PROTECTED_ROLE_SLUGS, true)
            && ! in_array(self::MANAGE, $permissions, true)
            && array_diff($permissions, $this->permissions) === []
        );
    }

    /** @param Collection<int, Role> $roles Roles with permissions loaded. */
    public function canUpdate(Collection $roles, bool $isSelf): bool
    {
        return $this->canManage() && (! $isSelf || $this->superAdmin)
            && $roles->every($this->canAssign(...));
    }

    /** @return list<string> */
    private static function permissionCodes(Role $role): array
    {
        return array_values($role->permissions->map(static fn (Permission $permission): string => $permission->code)->all());
    }
}
