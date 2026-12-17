<?php

namespace App\Queries;

use App\Models\Banner;
use App\Models\Media;
use App\Models\Product;
use App\Models\Slider;
use App\Support\PageBlocks;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\Storage;

/** @phpstan-type CatalogTab array{id: string, title: string, items: list<array<string, mixed>>} */
class PageBlockContentQuery
{
    public function __construct(private readonly PublicCatalogQuery $catalog) {}

    /** @param list<array{id: string, type: string, enabled: bool, data: array<string, mixed>}> $blocks
     * @return list<array{id: string, type: string, enabled: bool, data: array<string, mixed>}>
     */
    public function resolve(array $blocks): array
    {
        $blocks = array_values(array_filter($blocks, static fn (array $block): bool => $block['enabled']));
        $imageBlocks = array_filter($blocks, static fn (array $block): bool => $block['type'] !== 'catalog');
        $media = Media::query()->whereIn('id', PageBlocks::mediaIds($imageBlocks))->get()->keyBy('id');
        $products = $this->catalogProducts($blocks);
        foreach ($blocks as &$block) {
            if ($block['type'] === 'hero') {
                $id = $block['data']['slider_id'] ?? null;
                $block['data']['slides'] = $this->heroSlides(is_int($id) ? $id : null);
            }
            if ($block['type'] === 'catalog') {
                if (isset($block['data']['tabs'])) {
                    $block['data']['tabs'] = $this->resolveCatalogTabs($this->catalogTabs($block['data']), $products);
                }
            } else {
                $block['data'] = $this->resolveImages($block['data'], $media);
            }
        }

        return $blocks;
    }

    /**
     * @param  list<array{id: string, type: string, enabled: bool, data: array<string, mixed>}>  $blocks
     * @return Collection<int, Product>
     */
    private function catalogProducts(array $blocks): Collection
    {
        $ids = [];
        foreach ($blocks as $block) {
            if ($block['type'] !== 'catalog') {
                continue;
            }
            foreach ($this->catalogTabs($block['data']) as $tab) {
                foreach ($tab['items'] as $card) {
                    $id = $card['product_id'] ?? null;
                    if (is_int($id)) {
                        $ids[$id] = true;
                    }
                }
            }
        }

        return $this->catalog->linkedCards(array_keys($ids));
    }

    /**
     * @param  array<string, mixed>  $data
     * @return list<CatalogTab>
     */
    private function catalogTabs(array $data): array
    {
        /** @var list<CatalogTab> $tabs */
        $tabs = $data['tabs'] ?? [];

        return $tabs;
    }

    /**
     * @param  list<CatalogTab>  $tabs
     * @param  Collection<int, Product>  $products
     * @return list<array{id: string, title: string, items: list<Product>}>
     */
    private function resolveCatalogTabs(array $tabs, Collection $products): array
    {
        return array_map(static function (array $tab) use ($products): array {
            $items = [];
            foreach ($tab['items'] as $card) {
                $id = $card['product_id'] ?? null;
                $product = is_int($id) ? $products->get($id) : null;
                if ($product?->category?->is_active === true) {
                    $items[$product->id] = $product;
                }
            }

            return [...$tab, 'items' => array_values($items)];
        }, $tabs);
    }

    /** @param array<string, mixed> $data
     * @param  Collection<int|string, Media>  $media
     * @return array<string, mixed>
     */
    private function resolveImages(array $data, Collection $media): array
    {
        foreach ($data as $key => $value) {
            if (is_array($value)) {
                /** @var array<string, mixed> $value */
                $data[$key] = $this->resolveImages($value, $media);
            } elseif (str_ends_with((string) $key, '_media_id') && is_int($value)) {
                $image = $media->get($value);
                if ($image?->disk === 'public') {
                    $urlKey = substr((string) $key, 0, -strlen('_media_id')).'_url';
                    $data[$urlKey] = Storage::disk('public')->url($image->path);
                }
            }
        }

        return $data;
    }

    /**
     * @param  array<string, mixed>  $seo
     * @return array<string, mixed>
     */
    public function seo(array $seo): array
    {
        return $this->resolveImages($seo, Media::query()->whereIn('id', PageBlocks::mediaIds($seo))->get()->keyBy('id'));
    }

    /** @return list<array<string, mixed>> */
    public function heroSlides(?int $sliderId): array
    {
        if ($sliderId === null) {
            return [];
        }
        $slider = Slider::query()->whereKey($sliderId)->where('is_published', true)->first();
        if ($slider === null) {
            return [];
        }

        return array_values($slider->banners()->with('image')->where('banners.is_published', true)->get()
            ->map(function (Banner $banner): array {
                $image = $banner->getRelation('image');

                return [
                    'id' => $banner->id, 'eyebrow' => $banner->eyebrow ?? '', 'title' => $banner->title,
                    'description' => $banner->description ?? '',
                    'image_url' => $image instanceof Media && $image->disk === 'public' ? Storage::disk('public')->url($image->path) : $banner->image_url,
                    'image_alt' => $banner->image_alt ?? ($image instanceof Media ? $image->alt ?? '' : ''),
                    'link_label' => $banner->link_label, 'link_url' => $banner->link_url,
                ];
            })->all());
    }
}
