import type { ManagedSeo } from '~/services/managedSeo'

export interface PublicBrand {
  id: number
  name: string
  slug: string
  description: string | null
  logoUrl: string | null
  logoAlt: string
  seo?: ManagedSeo
}
