<?php

namespace App\Queries;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use App\Support\CatalogSeoImage;

final class CatalogSeoDefaults
{
    public function __construct(private readonly PublishedPageQuery $pages) {}

    /** @return array{title: string, description: string, og_title: string, og_description: string, og_image_url: ?string, canonical_path: string} */
    public function forEntity(Product|Category|Brand $entity): array
    {
        if ($entity instanceof Category) {
            return $this->forCatalog();
        }

        $title = $entity->name.' — AgatCeramic';
        $fallback = $entity instanceof Product
            ? $entity->name.($entity->brand ? '. '.$entity->brand->name : '').'. Фото и характеристики товара.'
            : 'Товары '.$entity->name.' в каталоге AgatCeramic.';
        $description = $this->text(mb_substr($entity->description ?? '', 0, 300), $fallback);

        return [
            'title' => $title,
            'description' => $description,
            'og_title' => $entity instanceof Product ? $entity->name : $title,
            'og_description' => $description,
            'og_image_url' => CatalogSeoImage::url($entity),
            'canonical_path' => ($entity instanceof Product ? '/products/' : '/brand/').rawurlencode($entity->slug),
        ];
    }

    /** @return array{title: string, description: string, og_title: string, og_description: string, og_image_url: ?string, canonical_path: string} */
    private function forCatalog(): array
    {
        $page = $this->pages->seo('catalog');
        $seo = $page['seo'] ?? [];
        $title = $this->text($seo['title'] ?? null, $this->text($page['title'] ?? null, 'Каталог — AgatCeramic'));
        $description = $this->text($seo['description'] ?? null, 'Каталог плитки, керамогранита, мозаики и материалов для ремонта.');
        $image = $seo['og_image_url'] ?? null;

        return [
            'title' => $title,
            'description' => $description,
            'og_title' => $this->text($seo['og_title'] ?? null, $title),
            'og_description' => $this->text($seo['og_description'] ?? null, $description),
            'og_image_url' => is_string($image) && preg_match('#^(https?://|/(?!/))#i', $image) ? $image : null,
            'canonical_path' => '/catalog',
        ];
    }

    private function text(mixed $value, string $fallback): string
    {
        return is_string($value) && $value !== '' ? $value : $fallback;
    }
}
