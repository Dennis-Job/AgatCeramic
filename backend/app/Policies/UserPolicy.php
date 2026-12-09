<?php

namespace App\Policies;

use App\Models\User;

class UserPolicy extends AuthorizesPermissions
{
    public function viewAny(User $user): bool
    {
        return $this->allows($user, 'admin-users.view');
    }

    public function view(User $user, User $subject): bool
    {
        return $this->viewAny($user);
    }

    public function create(User $user): bool
    {
        return $this->allows($user, EmployeeDelegation::MANAGE);
    }

    public function update(User $user, User $subject): bool
    {
        // The management service checks the target and proposed roles under a lock.
        return $this->create($user);
    }

    public function delete(User $user, User $subject): bool
    {
        return $this->create($user);
    }
}
