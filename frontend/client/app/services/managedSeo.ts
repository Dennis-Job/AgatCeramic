import type { ContentSeo } from '~/types/contentPage'
import { imageUrl, safeLink } from '~/utils/siteUrls'

export interface ManagedSeoDto {
  title: string | null
  description: string | null
  og_title: string | null
  og_description: string | null
  og_image_url: string | null
}

export function mapManagedSeo(
  seo: ManagedSeoDto | null | undefined,
  publicBase: string,
): ContentSeo | undefined {
  if (!seo) return undefined
  return {
    title: seo.title?.trim() || '',
    description: seo.description?.trim() || '',
    ogTitle: seo.og_title?.trim() || '',
    ogDescription: seo.og_description?.trim() || '',
    ogImage: imageUrl(
      safeLink(seo.og_image_url, { allowHttp: true }),
      publicBase,
    ),
  }
}
