import type { ContentSeo } from '~/types/contentPage'

export interface PublicBrand {
  id: number
  name: string
  slug: string
  description: string | null
  logoUrl: string | null
  logoAlt: string
  seo?: ContentSeo
}
