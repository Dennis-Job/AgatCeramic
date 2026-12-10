import type { ProductUnit } from '~/features/product/types/product'

export interface CartProduct {
  name: string
  slug: string
  sku: string
  unit: ProductUnit
  primary_image_url: string | null
}

export interface CartItem {
  id: number
  product_id: number
  quantity: number
  unit_price: string | null
  line_total: string | null
  product: CartProduct | null
}

export interface CartData {
  identifier: string
  items: CartItem[]
}
