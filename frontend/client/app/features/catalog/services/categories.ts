import { mapManagedSeo, type ManagedSeoDto } from '~/services/managedSeo'
import { imageUrl, safeLink } from '~/utils/siteUrls'
import type { PublicCategory } from '../types/catalog'

interface PublicCategoryDto {
  name: string
  slug: string
  description: string | null
  image_url: string | null
  seo: ManagedSeoDto
}

export async function fetchPublicCategory(
  slug: string,
  requestBase: string,
  publicBase: string,
  signal?: AbortSignal,
): Promise<PublicCategory> {
  const { data } = await $fetch<{ data: PublicCategoryDto }>(
    new URL(
      'categories/' + encodeURIComponent(slug),
      requestBase.replace(/\/?$/, '/'),
    ).toString(),
    { retry: 0, timeout: 10_000, signal },
  )
  return {
    name: data.name,
    slug: data.slug,
    description: data.description,
    imageUrl:
      imageUrl(safeLink(data.image_url, { allowHttp: true }), publicBase) ||
      null,
    seo: mapManagedSeo(data.seo, publicBase),
  }
}
