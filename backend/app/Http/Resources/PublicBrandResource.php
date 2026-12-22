<?php

namespace App\Http\Resources;

use App\Models\Brand;
use App\Models\Media;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

/** @extends ApiResource<Brand> */
class PublicBrandResource extends ApiResource
{
    /** @return array<string, mixed> */
    #[\Override]
    public function toArray(Request $request): array
    {
        $logo = $this->publicImage($this->logo);
        $withCover = $this->relationLoaded('cover');
        $cover = $withCover ? $this->publicImage($this->cover) : null;

        return [
            'id' => $this->id, 'name' => $this->name, 'slug' => $this->slug, 'description' => $this->description,
            'logo_url' => $logo ? Storage::disk('public')->url($logo->path) : null,
            'logo_alt' => $logo?->alt ?: $this->name,
            'cover_url' => $this->when($withCover, $cover ? Storage::disk('public')->url($cover->path) : null),
            'cover_alt' => $this->when($withCover, $cover ? ($cover->alt ?: $this->name) : null),
            'canonical_path' => $this->whenHas('canonical_path'),
            'robots' => $this->whenHas('robots'),
            'seo' => $this->when($this->relationLoaded('seoMetadata'), fn (): array => SeoMetadataData::forPublic($this->seoMetadata)),
        ];
    }

    private function publicImage(?Media $image): ?Media
    {
        return $image?->disk === 'public' && $image->kind === 'image' && str_starts_with($image->mime_type, 'image/')
            ? $image : null;
    }
}
