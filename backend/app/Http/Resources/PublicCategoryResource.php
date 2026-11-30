<?php

namespace App\Http\Resources;

use App\Models\Category;
use App\Support\CatalogSeoImage;
use Illuminate\Http\Request;

/** @extends ApiResource<Category> */
class PublicCategoryResource extends ApiResource
{
    /** @return array<string, mixed> */
    #[\Override]
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id, 'name' => $this->name, 'slug' => $this->slug, 'description' => $this->description,
            'image_url' => CatalogSeoImage::imageUrl($this->image),
            'canonical_path' => $this->whenHas('canonical_path'),
            'robots' => $this->whenHas('robots'),
            'seo' => $this->when($this->relationLoaded('seoMetadata'), fn (): array => SeoMetadataData::forPublic($this->seoMetadata)),
        ];
    }
}
