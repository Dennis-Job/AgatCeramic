import type { ProductCollection } from '~/features/collections/types/collection'
import type { ManagedSeo } from '~/services/managedSeo'

export type ProductUnit =
  | 'piece'
  | 'square_meter'
  | 'linear_meter'
  | 'package'
  | 'kilogram'
  | 'liter'
  | 'set'

export interface ProductCard {
  id: number
  name: string
  slug: string
  price: string | null
  old_price: string | null
  unit: ProductUnit
  is_on_sale: boolean
  in_stock: boolean
  size?: string | null
  category: { id: number; name: string; slug: string }
  brand: { id: number; name: string; slug: string } | null
  image_url: string | null
  image_alt: string
}

export interface ProductImage {
  id: number
  url: string
  alt: string
  is_primary: boolean
  sort_order: number
}
export interface ProductAttribute {
  id: number
  slug: string
  name: string
  type: string
  unit: string | null
  value: string | number | boolean | string[] | null
  display_value: string
  group?: { id: number; name: string; sort_order: number } | null
}
export interface GroupProduct extends ProductCard {
  sku?: string
  axis_values: Pick<ProductAttribute, 'slug' | 'value' | 'display_value'>[]
}
export interface ProductDetail extends ProductCard {
  sku: string
  seo?: ManagedSeo
  article_number: string | null
  description: string | null
  brand:
    | (NonNullable<ProductCard['brand']> & {
        logo_url: string | null
        logo_alt: string | null
        page_available?: boolean
      })
    | null
  images: ProductImage[]
  attributes: ProductAttribute[]
  collection: ProductCollection | null
  group: {
    axes: Pick<ProductAttribute, 'id' | 'slug' | 'name' | 'type'>[]
    products: GroupProduct[]
  } | null
  related: ProductCard[]
  recommended: ProductCard[]
}
