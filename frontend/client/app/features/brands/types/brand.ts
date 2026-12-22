import type { ManagedSeo } from '~/services/managedSeo'

export interface BrandLogoLink {
  id: number
  name: string
  logoUrl: string
  to: string
}

export interface PublicBrand {
  id: number
  name: string
  slug: string
  description: string | null
  logoUrl: string | null
  logoAlt: string
  coverUrl: string | null
  coverAlt: string
  seo?: ManagedSeo
}
