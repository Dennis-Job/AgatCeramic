<?php

namespace App\Policies;

use App\Models\User;

class SeoMetadataPolicy extends AuthorizesPermissions
{
    public function manage(User $user): bool
    {
        return $this->allows($user, 'seo.manage');
    }
}
