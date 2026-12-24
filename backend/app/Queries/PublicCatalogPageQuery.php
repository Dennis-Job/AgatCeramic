<?php

namespace App\Queries;

use App\Data\PublicCatalogAttributeFilter;
use App\Data\PublicCatalogContext;
use App\Data\PublicCatalogPage;
use App\Models\Attribute;
use Illuminate\Database\Eloquent\Collection;

class PublicCatalogPageQuery
{
    public function __construct(
        private readonly PublicCatalogQuery $catalog,
        private readonly PublicCatalogNavigationQuery $navigation,
    ) {}

    /**
     * @param  array<string, mixed>  $filters
     * @param  list<PublicCatalogAttributeFilter>  $attributeFilters
     * @param  Collection<int, Attribute>|null  $attributeDefinitions
     */
    public function page(array $filters, array $attributeFilters = [], ?Collection $attributeDefinitions = null): PublicCatalogPage
    {
        $category = $filters['category'] ?? null;

        return new PublicCatalogPage(
            activeCategory: $this->catalog->activeCategory(is_string($category) ? $category : null),
            categories: $this->catalog->categories(),
            brands: $this->catalog->brandNavigation(),
            context: $this->context($filters, (bool) ($filters['include_filters'] ?? false), $attributeDefinitions),
            products: $this->catalog->products($filters, $attributeFilters),
        );
    }

    /** @param array<string, mixed> $scope */
    public function filterOptions(array $scope): PublicCatalogContext
    {
        return $this->context($scope, true);
    }

    /**
     * @param  array<string, mixed>  $scope
     * @param  Collection<int, Attribute>|null  $attributeDefinitions
     */
    private function context(array $scope, bool $includeFilters, ?Collection $attributeDefinitions = null): PublicCatalogContext
    {
        $brand = $scope['brand'] ?? null;
        $collection = $scope['collection_slug'] ?? null;

        return new PublicCatalogContext(
            navigation: $this->navigation->forBrand(is_string($brand) ? $brand : null, is_string($collection) ? $collection : null),
            filters: $includeFilters ? $this->catalog->filters($scope, $attributeDefinitions) : null,
        );
    }
}
