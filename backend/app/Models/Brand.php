<?php

namespace App\Models;

use Database\Factories\BrandFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

#[Fillable(['name', 'slug', 'description', 'country_code', 'logo_id', 'cover_id', 'is_active', 'show_in_catalog_menu'])]
class Brand extends Model
{
    /** @use HasFactory<BrandFactory> */
    use HasFactory;

    /** @return HasOne<SeoMetadata, $this> */
    public function seoMetadata(): HasOne
    {
        return $this->hasOne(SeoMetadata::class);
    }

    /** @return BelongsTo<Media, $this> */
    public function logo(): BelongsTo
    {
        return $this->belongsTo(Media::class, 'logo_id');
    }

    /** @return BelongsTo<Media, $this> */
    public function cover(): BelongsTo
    {
        return $this->belongsTo(Media::class, 'cover_id');
    }

    /** @return BelongsToMany<Media, $this> */
    public function documents(): BelongsToMany
    {
        return $this->belongsToMany(Media::class, 'brand_media_documents')->withPivot('sort_order')
            ->orderByPivot('sort_order')->orderBy('media.id');
    }

    /** @return HasMany<ProductCollection, $this> */
    public function collections(): HasMany
    {
        return $this->hasMany(ProductCollection::class);
    }

    /** @return array<string, string> */
    #[\Override]
    protected function casts(): array
    {
        return ['is_active' => 'boolean', 'show_in_catalog_menu' => 'boolean'];
    }
}
