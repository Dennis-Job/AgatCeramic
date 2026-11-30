<?php

namespace App\Queries;

use App\Enums\SeoRobots;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use App\Support\CatalogSeoImage;

final class CatalogSeoDefaults
{
    /** @return array{title: string, description: string, og_title: string, og_description: string, og_image_url: ?string, canonical_path: string, robots: string} */
    public function forEntity(Product|Category|Brand $entity): array
    {
        $title = $entity->name.' — AgatCeramic';
        [$prefix, $fallback] = match (true) {
            $entity instanceof Product => ['/products/', $entity->name.($entity->brand ? '. '.$entity->brand->name : '').'. Фото и характеристики товара.'],
            $entity instanceof Category => ['/category/', 'Товары категории «'.$entity->name.'» в каталоге AgatCeramic.'],
            default => ['/brand/', 'Товары '.$entity->name.' в каталоге AgatCeramic.'],
        };
        $description = mb_substr($entity->description ?? '', 0, 300);
        if ($entity instanceof Category) {
            $description = trim($description);
        }
        $description = $description === '' ? $fallback : $description;

        return [
            'title' => $title,
            'description' => $description,
            'og_title' => $entity instanceof Product ? $entity->name : $title,
            'og_description' => $description,
            'og_image_url' => CatalogSeoImage::url($entity),
            'canonical_path' => $prefix.rawurlencode($entity->slug),
            'robots' => SeoRobots::IndexFollow->value,
        ];
    }
}
