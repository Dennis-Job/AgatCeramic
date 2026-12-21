<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['name', 'address', 'phone', 'is_published', 'image_media_id', 'map_embeds'])]
class Store extends Model
{
    /** @return BelongsTo<Media, $this> */
    public function image(): BelongsTo
    {
        return $this->belongsTo(Media::class, 'image_media_id');
    }

    /** @return HasMany<StoreWorkingHour, $this> */
    public function workingHours(): HasMany
    {
        return $this->hasMany(StoreWorkingHour::class)->orderBy('weekday');
    }

    /** @return array<string, string> */
    #[\Override]
    protected function casts(): array
    {
        return ['is_published' => 'boolean', 'image_media_id' => 'integer', 'map_embeds' => 'array'];
    }
}
