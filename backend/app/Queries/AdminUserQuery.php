<?php

namespace App\Queries;

use App\Models\Role;
use App\Models\User;
use App\Policies\EmployeeDelegation;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Collection;

class AdminUserQuery
{
    /**
     * @param  array<string, mixed>  $filters
     * @return LengthAwarePaginator<int, User>
     */
    public function paginate(User $actor, array $filters, int $perPage): LengthAwarePaginator
    {
        $query = User::query()->with('roles.permissions:id,code');

        $search = $filters['search'] ?? null;
        $search = is_string($search) ? trim($search) : '';
        if ($search !== '') {
            $pattern = '%'.mb_strtolower($search).'%';
            $query->where(static function ($query) use ($pattern): void {
                $query->whereRaw('LOWER(name) LIKE ?', [$pattern])
                    ->orWhereRaw('LOWER(email) LIKE ?', [$pattern]);
            });
        }

        $status = $filters['status'] ?? null;
        $status = is_string($status) ? trim($status) : '';
        if ($status !== '') {
            $query->where('status', $status);
        }

        $delegation = $this->delegation($actor);

        return $query->orderBy('name')->paginate($perPage)->withQueryString()
            ->through(fn (User $user): User => $this->withCapabilities($user, $actor, $delegation));
    }

    public function prepare(User $actor, User $user): User
    {
        return $this->withCapabilities($user->loadMissing('roles.permissions:id,code'), $actor, $this->delegation($actor));
    }

    /** @return Collection<int, Role> */
    public function assignableRoles(User $actor): Collection
    {
        $delegation = $this->delegation($actor);

        return $delegation->canManage()
            ? Role::query()->with('permissions:id,code')->orderBy('name')->get()->filter($delegation->canAssign(...))->values()
            : new Collection;
    }

    private function delegation(User $actor): EmployeeDelegation
    {
        return new EmployeeDelegation($actor->roles()->with('permissions:id,code')->get());
    }

    private function withCapabilities(User $user, User $actor, EmployeeDelegation $delegation): User
    {
        $isSelf = $actor->is($user);
        $canUpdate = $delegation->canUpdate($user->roles, $isSelf);

        $user->setAttribute('can_update', $canUpdate);
        $user->setAttribute('can_delete', $canUpdate && ! $isSelf);

        return $user;
    }
}
