<?php

namespace App\Queries;

use App\Models\Media;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

class MediaQuery
{
    /** @return LengthAwarePaginator<int, Media> */
    public function paginate(?string $kind, string $search): LengthAwarePaginator
    {
        $query = Media::query()->when($kind, fn (Builder $query) => $query->where('kind', $kind));

        if ($search !== '') {
            $pattern = '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], mb_strtolower($search)).'%';
            $id = ctype_digit($search)
                ? filter_var(ltrim($search, '0'), FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]])
                : false;

            $query->where(static function (Builder $query) use ($pattern, $id): void {
                $query->whereRaw("LOWER(title) LIKE ? ESCAPE '!'", [$pattern]);
                if ($id !== false) {
                    $query->orWhere('id', $id);
                }
            });
        }

        return $query->orderByDesc('id')->paginate(25)
            ->appends(['kind' => $kind, 'search' => $search === '' ? null : $search]);
    }
}
