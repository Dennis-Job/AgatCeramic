import type { JSONContent } from '@tiptap/vue-3'
import type {
  AccordionItem,
  BlockData,
  BlockType,
  PageBlock,
} from '../types/block.types'

export const blockLabels: Record<BlockType, string> = {
  hero: 'Слайдер',
  marquee: 'Бегущая строка',
  categories: 'Сетка баннеров',
  materials: 'Меню баннеров',
  promo: 'Промо',
  about: 'О проекте',
  guide: 'Советы',
  text: 'Текст',
  accordion: 'Гармошка',
  stores: 'Магазины',
  catalog: 'Каталог',
}

export function canAddBlock(type: string, blocks: PageBlock[]): boolean {
  return (
    type === 'text' ||
    type === 'accordion' ||
    !blocks.some((block) => block.type === type)
  )
}

export function createAccordionItem(): AccordionItem {
  return { id: crypto.randomUUID(), title: '', content: null }
}

function hasText(node: JSONContent | null): boolean {
  return Boolean(
    (node?.text && /[^\s\p{Z}\p{Cf}]/u.test(node.text)) ||
    node?.content?.some(hasText),
  )
}

export function accordionValidationError(blocks: PageBlock[]): string {
  for (const [blockIndex, block] of blocks.entries()) {
    if (block.type !== 'accordion') continue
    for (const [sectionIndex, item] of block.data.items.entries()) {
      const location = `раздела ${sectionIndex + 1} в блоке ${blockIndex + 1} «Гармошка»`
      if (!item.title.trim()) return `Введите заголовок ${location}.`
      if (!hasText(item.content)) return `Введите текст ${location}.`
    }
  }
  return ''
}

export function blankBlockData(): BlockData {
  const heading = () => ({ eyebrow: '', title: '', description: '' })
  const cta = () => ({ link_label: '', link_url: '' })
  return {
    hero: { slider_id: null },
    marquee: { topics: [''] },
    categories: {
      ...heading(),
      items: [
        {
          id: '',
          name: '',
          short_description: '',
          description: '',
          image_url: '',
          image_media_id: null,
          image_alt: '',
        },
      ],
    },
    materials: { ...heading(), items: [] },
    promo: { ...heading(), ...cta() },
    about: {
      ...heading(),
      ...cta(),
      image_url: '',
      image_media_id: null,
      image_alt: '',
    },
    guide: { eyebrow: '', title: '', items: [{ title: '', description: '' }] },
    text: { title: '', body: '' },
    accordion: { title: '', items: [] },
    stores: { title: '' },
    catalog: { title: '', description: '', tabs: [] },
  }
}

export function createBlock(type: BlockType): PageBlock {
  return {
    id: `${type}-${crypto.randomUUID()}`,
    type,
    enabled: true,
    data:
      type === 'accordion'
        ? { title: '', items: [createAccordionItem()] }
        : blankBlockData()[type],
  } as PageBlock
}

export function moveBlock(
  blocks: { id: string }[],
  id: string,
  offset: -1 | 1,
): void {
  const index = blocks.findIndex((block) => block.id === id)
  const next = index + offset
  if (index < 0 || next < 0 || next >= blocks.length) return
  ;[blocks[index], blocks[next]] = [blocks[next]!, blocks[index]!]
}
