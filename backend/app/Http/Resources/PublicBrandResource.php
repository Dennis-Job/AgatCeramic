<?php

namespace App\Http\Resources;

use App\Models\Brand;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

/** @extends ApiResource<Brand> */
class PublicBrandResource extends ApiResource
{
    /** @return array<string, mixed> */
    #[\Override]
    public function toArray(Request $request): array
    {
        $logo = $this->logo;
        $publicImage = $logo?->disk === 'public' && $logo->kind === 'image' && str_starts_with($logo->mime_type, 'image/');

        return [
            'id' => $this->id, 'name' => $this->name, 'slug' => $this->slug, 'description' => $this->description,
            'logo_url' => $publicImage ? Storage::disk('public')->url($logo->path) : null,
            'logo_alt' => $publicImage ? ($logo->alt ?: $this->name) : $this->name,
            'canonical_path' => $this->whenHas('canonical_path'),
            'robots' => $this->whenHas('robots'),
            'seo' => $this->when($this->relationLoaded('seoMetadata'), fn (): array => SeoMetadataData::forPublic($this->seoMetadata)),
        ];
    }
}
