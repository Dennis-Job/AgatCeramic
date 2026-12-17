import type { JSONContent } from '@tiptap/vue-3'
import type { HomePageContent } from '../../homepage/types/homepage.types'

export type BodyBlockType =
  'marquee' | 'categories' | 'materials' | 'promo' | 'about' | 'guide'
export type BodyContent = Pick<HomePageContent, BodyBlockType>
export type MiniCatalogCard = {
  id: string
  product_id?: number | null
  name?: string
  price?: string
  image_url?: string
  image_media_id?: number | null
  image_alt?: string
}
export type MiniCatalogTab = {
  id: string
  title: string
  items: MiniCatalogCard[]
}
export type MiniCatalogBlock = {
  title: string
  description: string
  tabs?: MiniCatalogTab[]
}
export type AccordionItem = {
  id: string
  title: string
  content: JSONContent | null
}
export type AccordionBlock = {
  title: string
  items: AccordionItem[]
}
export type BlockData = BodyContent & {
  hero: { slider_id: number | null }
  text: { title: string; body: string; content?: JSONContent | null }
  accordion: AccordionBlock
  stores: { title: string }
  catalog: MiniCatalogBlock
}
export type BlockType = keyof BlockData
export type PageBlock = {
  [T in BlockType]: {
    id: string
    type: T
    enabled: boolean
    data: BlockData[T]
  }
}[BlockType]
