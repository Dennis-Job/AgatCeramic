<?php

namespace App\Models;

use Database\Factories\CategoryFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

/** @property bool $uses_collections */
#[Fillable(['parent_id', 'name', 'slug', 'description', 'image_id', 'is_parent', 'is_active', 'uses_collections', 'sort_order'])]
class Category extends Model
{
    /** @use HasFactory<CategoryFactory> */
    use HasFactory;

    /** @return HasOne<SeoMetadata, $this> */
    public function seoMetadata(): HasOne
    {
        return $this->hasOne(SeoMetadata::class);
    }

    /** @return BelongsTo<Media, $this> */
    public function image(): BelongsTo
    {
        return $this->belongsTo(Media::class, 'image_id');
    }

    /** @return BelongsToMany<Media, $this> */
    public function documents(): BelongsToMany
    {
        return $this->belongsToMany(Media::class, 'category_media_documents')->withPivot('sort_order')
            ->orderByPivot('sort_order')->orderBy('media.id');
    }

    /** @return BelongsTo<Category, $this> */
    public function parent(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_id');
    }

    /** @return HasMany<Category, $this> */
    public function children(): HasMany
    {
        return $this->hasMany(self::class, 'parent_id');
    }

    /** @return HasMany<Product, $this> */
    public function products(): HasMany
    {
        return $this->hasMany(Product::class);
    }

    /** @return BelongsToMany<Attribute, $this> */
    public function attributes(): BelongsToMany
    {
        return $this->belongsToMany(Attribute::class, 'category_attribute')
            ->withPivot(['sort_order', 'is_required'])
            ->withTimestamps()
            ->orderByPivot('sort_order')
            ->orderBy('attributes.name');
    }

    /** @return BelongsToMany<AttributeGroup, $this> */
    public function attributeGroups(): BelongsToMany
    {
        return $this->belongsToMany(AttributeGroup::class, 'category_attribute_group')
            ->withPivot('sort_order')->withTimestamps()->orderByPivot('sort_order')->orderBy('attribute_groups.name');
    }

    /** @return array<string, string> */
    #[\Override]
    protected function casts(): array
    {
        return [
            'is_parent' => 'boolean',
            'is_active' => 'boolean',
            'uses_collections' => 'boolean',
        ];
    }
}
