<?php

namespace App\Queries;

use App\Models\SeoRedirect;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;

final class AdminSeoRedirectQuery
{
    /** @return LengthAwarePaginator<int, SeoRedirect> */
    public function listing(int $page): LengthAwarePaginator
    {
        return SeoRedirect::query()->orderByDesc('id')->paginate(25, page: $page);
    }
}
