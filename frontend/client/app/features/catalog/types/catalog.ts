import type { ProductCard } from '~/features/product/types/product'
import type { ManagedSeo } from '~/services/managedSeo'

export type CatalogCategory = ProductCard['category'] & {
  description: string | null
  image_url: string | null
}

export interface CatalogProduct extends ProductCard {
  description: string | null
}

export interface CatalogResult {
  data: CatalogProduct[]
  categories: CatalogCategory[]
  meta: {
    current_page: number
    last_page: number
    per_page: number
    total: number
  }
}

export interface CatalogAttribute {
  id: number
  name: string
  slug: string
  type: string
  unit: string | null
  options: { value: string; label: string }[]
}
export interface PublicCategory {
  name: string
  slug: string
  description: string | null
  imageUrl: string | null
  seo?: ManagedSeo
}
export interface AttributeFilter {
  values?: string[]
  min?: string
  max?: string
  text?: string
}
export interface CatalogFilters {
  price_range?: { min: string; max: string } | null
  brands: CatalogBrand[]
  collections: { id: number; name: string; brand_slug: string }[]
  attributes: CatalogAttribute[]
}
export interface CatalogFilterOptions {
  filters: CatalogFilters
  category_navigation: CatalogNavigation
}
export interface StandaloneCatalog<
  Seo = ManagedSeo | undefined,
> extends CatalogResult {
  categories: CatalogNavigationCategory[]
  filters: CatalogFilters
  brand_navigation: CatalogBrand[]
  category_navigation?: CatalogNavigation
  meta: CatalogResult['meta'] & {
    active_category?: { slug: string; seo: Seo } | null
  }
}
export interface CatalogNavigationCategory extends CatalogCategory {
  parent_id?: number | null
  product_count?: number
}
export interface CatalogNavigation {
  brand: CatalogBrand | null
  total: number
  categories: CatalogNavigationCategory[]
}
export type CatalogBrand = NonNullable<ProductCard['brand']>
export interface CatalogDraft {
  category: string
  brand: string
  collection: string
  price_from: string
  price_to: string
  in_stock: boolean
  is_on_sale: boolean
  attributes: Record<string, AttributeFilter>
}
export type CatalogQuery = Record<string, string>
