import { imageUrl } from '~/utils/siteUrls'
import { mapManagedSeo, type ManagedSeoDto } from '~/services/managedSeo'
import type { ProductCard, ProductDetail } from '../types/product'

type ProductDetailDto = Omit<ProductDetail, 'seo'> & {
  seo?: ManagedSeoDto | null
}

export function mapProductCard<T extends ProductCard>(
  product: T,
  publicBase: string,
  fallbackImage: '' | null = null,
): Omit<T, 'image_url'> & Pick<ProductCard, 'image_url'> {
  return {
    ...product,
    image_url: imageUrl(product.image_url, publicBase) || fallbackImage,
  }
}
export async function fetchProduct(
  slug: string,
  requestBase: string,
  publicBase: string,
  signal?: AbortSignal,
): Promise<ProductDetail> {
  const endpoint = new URL(
    'products/' + encodeURIComponent(slug),
    requestBase.endsWith('/') ? requestBase : requestBase + '/',
  )
  const { data } = await $fetch<{ data: ProductDetailDto }>(
    endpoint.toString(),
    {
      retry: 0,
      signal,
    },
  )
  return {
    ...mapProductCard(data, publicBase),
    seo: mapManagedSeo(data.seo, publicBase),
    brand: data.brand
      ? {
          ...data.brand,
          logo_url: imageUrl(data.brand.logo_url, publicBase) || null,
        }
      : null,
    images: data.images
      .map((image) => ({ ...image, url: imageUrl(image.url, publicBase) }))
      .filter((image) => image.url),
    collection: data.collection
      ? {
          ...data.collection,
          image_url: imageUrl(data.collection.image_url, publicBase) || null,
        }
      : null,
    group: data.group
      ? {
          ...data.group,
          products: data.group.products.map((product) =>
            mapProductCard(product, publicBase),
          ),
        }
      : null,
    related: data.related.map((product) => mapProductCard(product, publicBase)),
    recommended: data.recommended.map((product) =>
      mapProductCard(product, publicBase),
    ),
  }
}
export function productPath(slug: string): string {
  return '/products/' + encodeURIComponent(slug)
}
