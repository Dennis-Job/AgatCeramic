<?php

namespace App\Queries;

use App\Enums\SeoEntityType;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Media;
use App\Models\Product;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

class AdminSeoQuery
{
    public function __construct(private readonly CatalogSeoDefaults $defaults) {}

    /** @return LengthAwarePaginator<int, Product>|LengthAwarePaginator<int, Category>|LengthAwarePaginator<int, Brand> */
    public function entities(SeoEntityType $type, string $search, int $perPage): LengthAwarePaginator
    {
        $query = $type->model()::query()->with($type->imageRelation());
        if ($search !== '') {
            $pattern = $this->containsPattern($search);
            $query->where(static function (Builder $query) use ($pattern, $type): void {
                $query->whereRaw("LOWER(name) LIKE ? ESCAPE '!'", [$pattern])
                    ->orWhereRaw("LOWER(slug) LIKE ? ESCAPE '!'", [$pattern]);
                if ($type === SeoEntityType::Product) {
                    $query->orWhereRaw("LOWER(sku) LIKE ? ESCAPE '!'", [$pattern]);
                }
            });
        }

        $columns = match ($type) {
            SeoEntityType::Product => ['id', 'name', 'slug'],
            SeoEntityType::Category => ['id', 'name', 'slug', 'image_id'],
            SeoEntityType::Brand => ['id', 'name', 'slug', 'logo_id'],
        };

        return $query->orderBy('name')->orderBy('id')->paginate($perPage, $columns)->withQueryString();
    }

    public function entity(SeoEntityType $type, int $id): Product|Category|Brand
    {
        return $type->model()::query()->with('seoMetadata.ogImage')->findOrFail($id);
    }

    /** @return array{title: string, description: string, og_title: string, og_description: string, og_image_url: ?string, canonical_path: string, robots: string} */
    public function defaults(SeoEntityType $type, Product|Category|Brand $entity): array
    {
        $entity->loadMissing($type->imageRelation());
        if ($entity instanceof Product) {
            $entity->loadMissing('brand');
        }

        return $this->defaults->forEntity($entity);
    }

    /** @return LengthAwarePaginator<int, Media> */
    public function images(string $search, int $perPage): LengthAwarePaginator
    {
        $query = Media::query()->publicImages();
        if ($search !== '') {
            $query->whereRaw("LOWER(title) LIKE ? ESCAPE '!'", [$this->containsPattern($search)]);
        }

        return $query->orderByDesc('id')->paginate($perPage)->withQueryString();
    }

    private function containsPattern(string $search): string
    {
        return '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], mb_strtolower($search)).'%';
    }
}
