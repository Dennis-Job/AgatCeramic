import { imageUrl } from '~/utils/siteUrls'
import { mapManagedSeo, type ManagedSeoDto } from '~/services/managedSeo'
import type { BrandLogoLink, PublicBrand } from '../types/brand'

interface PublicBrandDto {
  id: number
  name: string
  slug: string
  description: string | null
  logo_url: string | null
  logo_alt: string
  cover_url?: string | null
  cover_alt?: string | null
  seo?: ManagedSeoDto | null
}

export function brandPath(slug: string): string {
  return '/brand/' + encodeURIComponent(slug)
}

export async function fetchBrandLogoLinks(
  requestBase: string,
  publicBase: string,
  signal?: AbortSignal,
): Promise<BrandLogoLink[]> {
  const { data } = await $fetch<{
    data: Pick<PublicBrandDto, 'id' | 'name' | 'slug' | 'logo_url'>[]
  }>(
    new URL(
      'catalog/brand-navigation',
      requestBase.replace(/\/?$/, '/'),
    ).toString(),
    { retry: 0, timeout: 3000, signal },
  )

  return data.flatMap(({ id, name, slug, logo_url }) => {
    const logoUrl = imageUrl(logo_url, publicBase)
    return logoUrl ? [{ id, name, logoUrl, to: brandPath(slug) }] : []
  })
}

export async function fetchPublicBrand(
  slug: string,
  requestBase: string,
  publicBase: string,
  signal?: AbortSignal,
): Promise<PublicBrand> {
  const response = await $fetch<{ data: PublicBrandDto }>(
    new URL(
      'brands/' + encodeURIComponent(slug),
      requestBase.replace(/\/?$/, '/'),
    ).toString(),
    { retry: 0, timeout: 10_000, signal },
  )
  return {
    id: response.data.id,
    name: response.data.name,
    slug: response.data.slug,
    description: response.data.description,
    logoUrl: imageUrl(response.data.logo_url, publicBase) || null,
    logoAlt: response.data.logo_alt || response.data.name,
    coverUrl: imageUrl(response.data.cover_url, publicBase) || null,
    coverAlt: response.data.cover_alt?.trim() || response.data.name,
    seo: mapManagedSeo(response.data.seo, publicBase),
  }
}
