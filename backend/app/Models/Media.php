<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['kind', 'disk', 'path', 'thumbnail_path', 'mime_type', 'size', 'title', 'alt', 'width', 'height'])]
class Media extends Model
{
    /** @param Builder<Media> $query */
    #[Scope]
    protected function publicImages(Builder $query): void
    {
        $query->where('disk', 'public')->where('kind', 'image')->whereLike('mime_type', 'image/%', caseSensitive: true);
    }

    /** @return array<string, string> */
    #[\Override]
    protected function casts(): array
    {
        return ['size' => 'integer', 'width' => 'integer', 'height' => 'integer'];
    }
}
