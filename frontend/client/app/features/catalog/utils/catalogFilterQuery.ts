import type {
  AttributeFilter,
  CatalogDraft,
  CatalogQuery,
} from '../types/catalog'
import { validCatalogSort } from './catalogSort.ts'

/** A typed projection for the UI, never a replacement for the incoming API query. */
export function parseCatalogAttributes(
  value: string | undefined,
): Record<string, AttributeFilter> | undefined {
  try {
    const parsed: unknown = JSON.parse(value || '{}')
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      return undefined
    return Object.fromEntries(
      Object.entries(parsed).flatMap(([id, raw]) => {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return []
        const filter = raw as Record<string, unknown>
        return [
          [
            id,
            {
              ...(Array.isArray(filter.values) &&
              filter.values.every((value) => typeof value === 'string')
                ? { values: filter.values }
                : {}),
              ...(typeof filter.min === 'string' ? { min: filter.min } : {}),
              ...(typeof filter.max === 'string' ? { max: filter.max } : {}),
              ...(typeof filter.text === 'string' ? { text: filter.text } : {}),
            },
          ],
        ]
      }),
    )
  } catch {
    return undefined
  }
}

export function serializeCatalogAttributes(
  attributes: Record<string, AttributeFilter>,
): string | undefined {
  const clean = Object.fromEntries(
    Object.entries(attributes).flatMap(([id, filter]) => {
      const value = {
        ...(filter.values?.length ? { values: filter.values } : {}),
        ...(filter.min?.trim() ? { min: filter.min.trim() } : {}),
        ...(filter.max?.trim() ? { max: filter.max.trim() } : {}),
        ...(filter.text?.trim() ? { text: filter.text.trim() } : {}),
      }
      return Object.keys(value).length ? [[id, value]] : []
    }),
  )
  return Object.keys(clean).length ? JSON.stringify(clean) : undefined
}

export function catalogDraftFromQuery(query: CatalogQuery): CatalogDraft {
  return {
    category: query.category || '',
    brand: query.brand || '',
    collection: query.collection || '',
    price_from: query.price_from || '',
    price_to: query.price_to || '',
    in_stock: query.in_stock === '1',
    is_on_sale: query.is_on_sale === '1',
    attributes: parseCatalogAttributes(query.attributes) || {},
  }
}

export function catalogQueryFromDraft(
  draft: CatalogDraft,
  query: CatalogQuery,
): CatalogQuery {
  const value: CatalogQuery = {}
  const sort = validCatalogSort(query.sort)
  if (sort) value.sort = sort
  if (draft.category) value.category = draft.category
  for (const key of ['brand', 'collection', 'price_from', 'price_to'] as const)
    if (draft[key].trim()) value[key] = draft[key].trim()
  if (draft.in_stock) value.in_stock = '1'
  if (draft.is_on_sale) value.is_on_sale = '1'
  const attributes = serializeCatalogAttributes(draft.attributes)
  if (attributes) value.attributes = attributes
  return value
}

export function removeCatalogFilter(
  query: CatalogQuery,
  key: string,
  attributeId?: string,
): CatalogQuery {
  const value = { ...query }
  delete value.page
  if (key === 'attributes' && attributeId) {
    const attributes = parseCatalogAttributes(value.attributes) || {}
    delete attributes[attributeId]
    if (Object.keys(attributes).length)
      value.attributes = JSON.stringify(attributes)
    else delete value.attributes
  } else {
    delete value[key]
    if (key === 'brand') delete value.collection
    if (key === 'category') {
      delete value.attributes
      delete value.collection
    }
  }
  return value
}
