export type WorkingHour = {
  weekday: number
  is_closed: boolean
  opens_at: string | null
  closes_at: string | null
}

export const storeMapProviders = {
  yandex: 'Яндекс Карты',
  two_gis: '2ГИС',
  google: 'Google Maps',
} as const

export type StoreMapProvider = keyof typeof storeMapProviders
export type StoreMapEmbeds = Partial<Record<StoreMapProvider, string | null>>

export type Store = {
  id: number
  name: string
  address: string
  phone: string | null
  is_published: boolean
  image_media_id: number | null
  image_url: string | null
  image_alt: string | null
  map_embeds: StoreMapEmbeds
  working_hours: WorkingHour[]
  created_at: string
  updated_at: string
}

export type StoreForm = Pick<
  Store,
  'name' | 'address' | 'phone' | 'is_published' | 'image_media_id'
> & {
  map_embeds: Record<StoreMapProvider, string>
}
