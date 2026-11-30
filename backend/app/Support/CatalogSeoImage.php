<?php

namespace App\Support;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Media;
use App\Models\Product;
use App\Models\ProductImage;
use Illuminate\Support\Facades\Storage;

final class CatalogSeoImage
{
    public static function url(Product|Category|Brand $entity): ?string
    {
        return self::imageUrl(match (true) {
            $entity instanceof Product => $entity->primaryImage,
            $entity instanceof Category => $entity->image,
            $entity instanceof Brand => $entity->logo,
        });
    }

    public static function imageUrl(Media|ProductImage|null $image): ?string
    {
        if ($image?->disk !== 'public') {
            return null;
        }
        if ($image instanceof Media && ($image->kind !== 'image' || ! str_starts_with($image->mime_type, 'image/'))) {
            return null;
        }

        return Storage::disk('public')->url($image->path);
    }
}
