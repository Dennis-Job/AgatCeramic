import type { ContentSeo } from '~/types/contentPage'
import { imageUrl, safeLink } from '~/utils/siteUrls'
import { canonicalPath } from '#shared/utils/pageUrls'
import { catalogRobots } from '#shared/utils/robots'

export interface ManagedSeoDto {
  title: string | null
  description: string | null
  og_title: string | null
  og_description: string | null
  og_image_url: string | null
  canonical_path?: string | null
  robots?: string | null
}

export interface ManagedSeo extends ContentSeo {
  canonicalPath: string | null
  robots: ReturnType<typeof catalogRobots>
}

export function mapManagedSeo(
  seo: ManagedSeoDto | null | undefined,
  publicBase: string,
): ManagedSeo | undefined {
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
    canonicalPath: canonicalPath(seo.canonical_path),
    robots: catalogRobots(seo.robots),
  }
}
