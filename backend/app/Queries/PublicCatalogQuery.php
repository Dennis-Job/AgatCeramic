<?php

namespace App\Queries;

use App\Models\Attribute;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Media;
use App\Models\Product;
use App\Models\ProductCollection;
use Brick\Math\BigDecimal;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Relations\Relation;

class PublicCatalogQuery
{
    public function __construct(private readonly PublicCatalogAttributeQuery $attributeQuery) {}

    /**
     * @param  array<string, mixed>  $filters
     * @param  Collection<int, Attribute>|null  $attributeDefinitions
     * @return LengthAwarePaginator<int, Product>
     */
    public function products(array $filters = [], ?Collection $attributeDefinitions = null): LengthAwarePaginator
    {
        $query = $this->scope($filters);
        if (is_string($filters['brand'] ?? null) && $filters['brand'] !== '') {
            $query->whereHas('brand', fn ($brand) => $brand->where('slug', $filters['brand']));
        }
        if (is_string($filters['collection'] ?? null) && $filters['collection'] !== '') {
            $query->whereHas('collection', fn ($collection) => $collection->where('is_active', true)->where('name', $filters['collection']));
        }
        foreach (['price_from' => '>=', 'price_to' => '<='] as $key => $operator) {
            if (isset($filters[$key])) {
                $query->where('price', $operator, $filters[$key]);
            }
        }
        if ($filters['in_stock'] ?? false) {
            $query->where('stock_quantity', '>', 0);
        }
        if ($filters['is_on_sale'] ?? false) {
            $query->where('is_on_sale', true);
        }
        $raw = $filters['attributes'] ?? null;
        if (is_string($raw)) {
            $category = $filters['category'] ?? null;
            $definitions = $attributeDefinitions ?? $this->filterAttributes(is_string($category) ? $category : null);
            $this->applyAttributeFilters($query, $raw, $definitions);
        }
        match ($filters['sort'] ?? 'name_asc') {
            'price_asc' => $query->orderByRaw('CASE WHEN price IS NULL THEN 1 ELSE 0 END')->orderBy('price'),
            'price_desc' => $query->orderByRaw('CASE WHEN price IS NULL THEN 1 ELSE 0 END')->orderByDesc('price'),
            'name_desc' => $query->orderByDesc('name'),
            'newest' => $query->orderByDesc('created_at'),
            default => $query->orderBy('name'),
        };

        return $query->with(['category', 'brand', 'primaryImage', ...$this->cardSizeRelations()])
            ->withAggregate('seoMetadata as canonical_path', 'canonical_path')
            ->withAggregate('seoMetadata as robots', 'robots')
            ->orderBy('id')->paginate(24)->withQueryString();
    }

    /**
     * @param  list<int>  $ids
     * @return Collection<int, Product>
     */
    public function linkedCards(array $ids): Collection
    {
        if ($ids === []) {
            return new Collection;
        }

        return $this->scope([])->whereKey($ids)
            ->with(['category', 'brand', 'primaryImage', ...$this->cardSizeRelations()])
            ->get(['id', 'name', 'slug', 'category_id', 'brand_id', 'price', 'old_price', 'unit', 'stock_quantity', 'is_on_sale'])
            ->keyBy(fn (Product $product): int => $product->id);
    }

    /** @return array{attributeValues: \Closure(Relation<*, *, *>): mixed, 0: string} */
    private function cardSizeRelations(): array
    {
        return [
            'attributeValues' => fn (Relation $query) => $query->getQuery()->whereHas('attribute', fn ($attribute) => $attribute->where('slug', 'razmer')->where('is_visible_on_product_page', true)),
            'attributeValues.attribute.options',
        ];
    }

    /**
     * @param  Builder<Product>  $query
     * @param  Collection<int, Attribute>  $definitions
     */
    private function applyAttributeFilters(Builder $query, string $raw, Collection $definitions): void
    {
        $filters = json_decode($raw, true, 32, JSON_THROW_ON_ERROR);
        if (! is_array($filters)) {
            return;
        }

        $definitionsById = $definitions->keyBy('id');
        foreach ($filters as $id => $filter) {
            $attribute = $definitionsById->get((int) $id);
            if ($attribute !== null && is_array($filter)) {
                $this->attributeQuery->apply($query, $attribute, $filter);
            }
        }
    }

    /** @param array<string, mixed> $filters
     * @return Builder<Product>
     */
    public function scope(array $filters): Builder
    {
        $query = Product::query()->where('is_active', true)->whereHas('category', fn ($category) => $category->where('is_active', true));
        $collectionSlug = $filters['collection_slug'] ?? null;
        if (is_string($collectionSlug) && $collectionSlug !== '') {
            $brand = $filters['brand'] ?? null;
            $collectionIds = ProductCollection::query()->published(is_string($brand) ? $brand : '')
                ->where('slug', $collectionSlug)->select('id');
            $query->whereIn('collection_id', $collectionIds);
        }
        if (is_string($filters['category'] ?? null) && $filters['category'] !== '') {
            if ($filters['category_descendants'] ?? false) {
                // Traverse every ancestor; publication still depends only on the product's own category.
                $query->whereRaw('category_id IN (WITH RECURSIVE subtree AS (SELECT id FROM categories WHERE slug = ? AND is_active = ? UNION SELECT c.id FROM categories c JOIN subtree s ON c.parent_id = s.id) SELECT id FROM subtree)', [$filters['category'], true]);
            } else {
                $query->whereHas('category', fn ($category) => $category->where('slug', $filters['category']));
            }
        }

        return $query;
    }

    /** @return Collection<int, Attribute> */
    public function filterAttributes(?string $category): Collection
    {
        if ($category === null || $category === '') {
            return new Collection;
        }

        return Attribute::query()->where('is_filterable', true)->where('slug', '!=', 'kollektsiya')
            ->whereHas('categories', fn ($query) => $query->where('slug', $category)->where('is_active', true))
            ->with('options')->orderBy('sort_order')->orderBy('name')->orderBy('id')->get();
    }

    /**
     * @param  array<string, mixed>  $filters
     * @param  Collection<int, Attribute>|null  $attributeDefinitions
     * @return array<string, mixed>
     */
    public function filters(array $filters, ?Collection $attributeDefinitions = null): array
    {
        $scope = $this->scope($filters);
        $brands = Brand::query()->where('is_active', true)->whereIn('id', (clone $scope)->select('brand_id'))->orderBy('name')->orderBy('id')->get(['id', 'name', 'slug']);
        $collections = ProductCollection::query()->where('is_active', true)->whereIn('id', (clone $scope)->select('collection_id'))
            ->whereHas('brand', fn ($brand) => $brand->where('slug', $filters['brand'] ?? null))
            ->with('brand')->orderBy('name')->orderBy('id')->get();
        $category = $filters['category'] ?? null;
        $attributes = $attributeDefinitions ?? $this->filterAttributes(is_string($category) ? $category : null);
        $options = $this->attributeQuery->options($scope, $attributes);

        return [
            'price_range' => $this->priceRange($scope, $filters),
            'brands' => $brands->map(fn (Brand $brand) => ['id' => $brand->id, 'name' => $brand->name, 'slug' => $brand->slug])->all(),
            'collections' => $collections->map(fn (ProductCollection $collection) => ['id' => $collection->id, 'name' => $collection->name, 'brand_slug' => $collection->brand?->slug])->all(),
            'attributes' => $attributes->map(fn (Attribute $attribute) => [
                'id' => $attribute->id, 'name' => $attribute->name, 'slug' => $attribute->slug, 'type' => $attribute->type, 'unit' => $attribute->unit,
                'options' => $options[$attribute->id],
            ])->all(),
        ];
    }

    /**
     * @param  Builder<Product>  $scope
     * @param  array<string, mixed>  $filters
     * @return array{min: string, max: string}|null
     */
    private function priceRange(Builder $scope, array $filters): ?array
    {
        $query = clone $scope;
        if (is_string($filters['brand'] ?? null) && $filters['brand'] !== '') {
            $query->whereHas('brand', fn ($brand) => $brand->where('slug', $filters['brand']));
        }
        /** @var object{min_price: int|float|string|null, max_price: int|float|string|null}|null $bounds */
        $bounds = $query->toBase()->selectRaw('MIN(price) AS min_price, MAX(price) AS max_price')->first();
        if ($bounds === null || $bounds->min_price === null || $bounds->max_price === null) {
            return null;
        }

        return [
            'min' => (string) BigDecimal::of((string) $bounds->min_price)->toScale(2),
            'max' => (string) BigDecimal::of((string) $bounds->max_price)->toScale(2),
        ];
    }

    /** @return Collection<int, Category> */
    public function categories(): Collection
    {
        return Category::query()->where('is_active', true)->with('image')->orderBy('sort_order')->orderBy('name')->orderBy('id')->get();
    }

    public function activeCategory(?string $slug): ?Category
    {
        return $slug === null ? null : Category::query()->where('slug', $slug)->where('is_active', true)
            ->with('seoMetadata.ogImage')->first();
    }

    /** @return Collection<int, Brand> */
    public function brandNavigation(): Collection
    {
        return $this->catalogMenuBrands()->get(['id', 'name', 'slug']);
    }

    /** @return Collection<int, Brand> */
    public function brandNavigationWithLogos(): Collection
    {
        return $this->catalogMenuBrands()
            ->withWhereHas('logo', function (Builder|Relation $logo): void {
                /** @var Builder<Media> $images */
                $images = $logo instanceof Relation ? $logo->getQuery() : $logo;
                $images->publicImages();
            })
            ->get(['id', 'name', 'slug', 'logo_id']);
    }

    /** @return Builder<Brand> */
    private function catalogMenuBrands(): Builder
    {
        return Brand::query()->where('is_active', true)->where('show_in_catalog_menu', true)
            ->orderBy('name')->orderBy('id');
    }
}
