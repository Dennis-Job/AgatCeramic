import { mapProductCard } from '~/features/product/services/products'
import { imageUrl } from '~/utils/siteUrls'
import { mapManagedSeo, type ManagedSeoDto } from '~/services/managedSeo'
import type {
  CatalogFilterOptions,
  CatalogQuery,
  CatalogResult,
  StandaloneCatalog,
} from '../types/catalog'

export async function fetchCatalogListing(
  requestBase: string,
  publicBase: string,
  page: number,
  filters: { category?: string; brand?: string; collection?: string } = {},
): Promise<CatalogResult> {
  const response = await $fetch<CatalogResult>(
    new URL('catalog', requestBase.replace(/\/?$/, '/')).toString(),
    { query: { page, ...filters } },
  )
  return {
    ...response,
    data: response.data.map((product) =>
      mapProductCard(product, publicBase, ''),
    ),
    categories: response.categories.map((category) => ({
      ...category,
      image_url: imageUrl(category.image_url, publicBase),
    })),
  }
}

export async function fetchStandaloneCatalog(
  requestBase: string,
  publicBase: string,
  query: CatalogQuery,
  {
    signal,
    includeFilters = true,
  }: { signal?: AbortSignal; includeFilters?: boolean } = {},
): Promise<StandaloneCatalog> {
  const response = await $fetch<StandaloneCatalog<ManagedSeoDto>>(
    new URL('catalog', requestBase.replace(/\/?$/, '/')).toString(),
    {
      query: {
        ...query,
        category_descendants: 1,
        ...(includeFilters ? { include_filters: 1 } : {}),
      },
      signal,
      retry: 0,
    },
  )
  const activeCategory = response.meta.active_category
  return {
    ...response,
    meta: {
      ...response.meta,
      active_category: activeCategory
        ? {
            ...activeCategory,
            seo: mapManagedSeo(activeCategory.seo, publicBase),
          }
        : activeCategory,
    },
    categories: response.categories,
    brand_navigation: response.brand_navigation || [],
    filters: response.filters || {
      brands: [],
      collections: [],
      attributes: [],
    },
    data: response.data.map((product) => mapProductCard(product, publicBase)),
  }
}

export function fetchCatalogFilterOptions(
  requestBase: string,
  scope: { category?: string; brand?: string; collection_slug?: string },
  signal: AbortSignal,
): Promise<CatalogFilterOptions> {
  return $fetch<CatalogFilterOptions>(
    new URL(
      'catalog/filter-options',
      requestBase.replace(/\/?$/, '/'),
    ).toString(),
    { query: { ...scope, category_descendants: 1 }, signal, retry: 0 },
  )
}
