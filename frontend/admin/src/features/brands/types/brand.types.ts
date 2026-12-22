import type { Media } from '../../media/types/media.types'

export type BrandOption = Pick<Brand, 'id' | 'name'>

export type Brand = {
  id: number
  name: string
  slug: string
  description: string | null
  country_code: string | null
  logo_id: number | null
  logo: Media | null
  cover_id: number | null
  cover: Media | null
  documents: Media[]
  is_active: boolean
  show_in_catalog_menu: boolean
  created_at: string
  updated_at: string
}

export type BrandPayload = Omit<
  Brand,
  'id' | 'created_at' | 'updated_at' | 'logo' | 'cover' | 'documents'
> & { document_ids: number[] }
