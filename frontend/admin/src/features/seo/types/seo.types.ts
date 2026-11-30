export type SeoEntityType = 'product' | 'category' | 'brand'

export type SeoEntity = {
  id: number
  name: string
  slug: string
  image_url: string | null
}

export type SeoMetadataFields = {
  title: string | null
  description: string | null
  og_title: string | null
  og_description: string | null
  og_image_media_id: number | null
  canonical_path: string | null
}

export type SeoEntityDetail = SeoEntity & {
  seo: SeoMetadataFields & { og_image_url: string | null }
  defaults: {
    title: string
    description: string
    og_title: string
    og_description: string
    og_image_url: string | null
    canonical_path: string
  }
}
