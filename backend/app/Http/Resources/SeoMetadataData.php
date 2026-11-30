<?php

namespace App\Http\Resources;

use App\Models\SeoMetadata;
use Illuminate\Support\Facades\Storage;

class SeoMetadataData
{
    /** @return array{title: ?string, description: ?string, og_title: ?string, og_description: ?string, og_image_url: ?string, canonical_path: ?string, robots: ?string} */
    public static function forPublic(?SeoMetadata $metadata): array
    {
        $image = $metadata?->ogImage;

        return [
            'title' => $metadata?->title,
            'description' => $metadata?->description,
            'og_title' => $metadata?->og_title,
            'og_description' => $metadata?->og_description,
            'canonical_path' => $metadata?->canonical_path,
            'robots' => $metadata?->robots,
            'og_image_url' => $image !== null && $image->disk === 'public' && $image->kind === 'image' && str_starts_with($image->mime_type, 'image/')
                ? Storage::disk('public')->url($image->path) : null,
        ];
    }
}
