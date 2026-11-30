<?php

namespace App\Support;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use Illuminate\Support\Facades\Storage;

final class CatalogSeoImage
{
    public static function url(Product|Category|Brand $entity): ?string
    {
        $image = match (true) {
            $entity instanceof Product => $entity->primaryImage,
            $entity instanceof Category => $entity->image,
            $entity instanceof Brand => $entity->logo,
        };
        if ($image?->disk !== 'public') {
            return null;
        }
        if ($entity instanceof Brand && ($image->kind !== 'image' || ! str_starts_with($image->mime_type, 'image/'))) {
            return null;
        }

        return Storage::disk('public')->url($image->path);
    }
}
