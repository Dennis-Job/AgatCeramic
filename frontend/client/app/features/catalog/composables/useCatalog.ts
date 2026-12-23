import { fetchStandaloneCatalog } from '../services/catalog'
import { useCatalogDraftFilters } from './useCatalogDraftFilters'
import { catalogLocation } from '../utils/catalogLocation'
import { validCatalogSort } from '../utils/catalogSort'
import type {
  AttributeFilter,
  CatalogDraft,
  CatalogQuery,
} from '../types/catalog'

const keys = [
  'category',
  'brand',
  'collection',
  'price_from',
  'price_to',
  'in_stock',
  'is_on_sale',
  'sort',
  'attributes',
  'page',
] as const

function draftFrom(query: CatalogQuery): CatalogDraft {
  let attributes: Record<string, AttributeFilter> = {}
  try {
    const parsed: unknown = JSON.parse(query.attributes || '{}')
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      attributes = Object.fromEntries(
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
                ...(typeof filter.text === 'string'
                  ? { text: filter.text }
                  : {}),
              },
            ],
          ]
        }),
      )
    }
  } catch {
    /* Invalid direct links remain in the request for server validation. */
  }
  return {
    category: query.category || '',
    brand: query.brand || '',
    collection: query.collection || '',
    price_from: query.price_from || '',
    price_to: query.price_to || '',
    in_stock: query.in_stock === '1',
    is_on_sale: query.is_on_sale === '1',
    attributes,
  }
}

export function useCatalog(
  scope: { brand?: string; category?: string; collectionSlug?: string },
  isEditingDraft: () => boolean,
) {
  const route = useRoute()
  const editableKeys = keys.filter(
    (key) =>
      !(key === 'brand' && scope.brand) &&
      !(key === 'category' && scope.category) &&
      !(key === 'collection' && scope.collectionSlug),
  )
  const { requestBase, publicBase } = usePublicApiConfig()
  const query = computed<CatalogQuery>(() => ({
    ...Object.fromEntries(
      editableKeys.flatMap((key) => {
        const value = route.query[key]
        return typeof value === 'string' && value !== '' ? [[key, value]] : []
      }),
    ),
    ...(scope.brand ? { brand: scope.brand } : {}),
    ...(scope.category ? { category: scope.category } : {}),
    ...(scope.collectionSlug ? { collection_slug: scope.collectionSlug } : {}),
  }))
  const draft = ref(draftFrom(query.value))
  const invalidQuery = computed(() =>
    editableKeys.some(
      (key) =>
        route.query[key] !== undefined && typeof route.query[key] !== 'string',
    ),
  )
  const result = useAsyncData(
    () =>
      'standalone-catalog:' + JSON.stringify([query.value, invalidQuery.value]),
    (_app, { signal }) => {
      if (invalidQuery.value)
        throw createError({ statusCode: 422, message: 'Invalid catalog link' })
      return fetchStandaloneCatalog(requestBase, publicBase, query.value, {
        signal,
      })
    },
  )
  let syncingDraft = false
  const metadataScope = () =>
    JSON.stringify([query.value.category || '', query.value.brand || ''])
  const previousMetadata = shallowRef<{
    scope: string
    catalog: NonNullable<typeof result.data.value>
  }>()
  watch(
    result.data,
    (catalog) => {
      if (catalog) previousMetadata.value = { scope: metadataScope(), catalog }
    },
    { immediate: true },
  )
  const metadata = computed(
    () =>
      result.data.value ||
      (previousMetadata.value?.scope === metadataScope()
        ? previousMetadata.value.catalog
        : undefined),
  )
  const draftChoices = useCatalogDraftFilters(
    draft,
    query,
    metadata,
    () => syncingDraft,
    isEditingDraft,
  )
  watch(query, (value) => {
    draftChoices.clear()
    syncingDraft = true
    draft.value = draftFrom(value)
    syncingDraft = false
  })
  function navigate(value: CatalogQuery, automatic = false) {
    return navigateTo({
      ...catalogLocation(route.path, value),
      state: { catalogAutomaticFilter: automatic },
    })
  }
  function apply(automatic = false) {
    const value: CatalogQuery = {}
    const sort = validCatalogSort(query.value.sort)
    if (sort) value.sort = sort
    if (draft.value.category) value.category = draft.value.category
    for (const key of [
      'brand',
      'collection',
      'price_from',
      'price_to',
    ] as const)
      if (draft.value[key].trim()) value[key] = draft.value[key].trim()
    if (draft.value.in_stock) value.in_stock = '1'
    if (draft.value.is_on_sale) value.is_on_sale = '1'
    const attributes = Object.fromEntries(
      Object.entries(draft.value.attributes).flatMap(([id, filter]) => {
        if (!filter || typeof filter !== 'object') return []
        const clean = {
          ...(Array.isArray(filter.values) && filter.values.length
            ? { values: filter.values }
            : {}),
          ...(filter.min?.trim() ? { min: filter.min.trim() } : {}),
          ...(filter.max?.trim() ? { max: filter.max.trim() } : {}),
          ...(filter.text?.trim() ? { text: filter.text.trim() } : {}),
        }
        return Object.keys(clean).length ? [[id, clean]] : []
      }),
    )
    if (Object.keys(attributes).length)
      value.attributes = JSON.stringify(attributes)
    return navigate(value, automatic)
  }
  function remove(key: string, attributeId?: string) {
    const value = { ...query.value }
    delete value.page
    if (key === 'attributes' && attributeId) {
      const attributes = { ...draftFrom(value).attributes }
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
    return navigate(value)
  }
  function sort(value: string) {
    const next = { ...query.value }
    delete next.page
    if (value === 'name_asc') delete next.sort
    else next.sort = value
    return navigate(next)
  }
  function clearDraft(scope: CatalogQuery = {}) {
    draftChoices.clear()
    syncingDraft = true
    draft.value = draftFrom(scope)
    syncingDraft = false
  }
  function resetDraft() {
    clearDraft({ category: draft.value.category, brand: draft.value.brand })
    void draftChoices.refresh()
  }
  function resetFilters() {
    const target: CatalogQuery = {}
    for (const key of ['category', 'brand'] as const)
      if (query.value[key]) target[key] = query.value[key]
    const sort = validCatalogSort(query.value.sort)
    if (sort) target.sort = sort
    clearDraft(target)
    return navigate(target)
  }
  function restoreDraft() {
    clearDraft(query.value)
  }
  function reset() {
    const sort = validCatalogSort(query.value.sort)
    const target: CatalogQuery = sort ? { sort } : {}
    clearDraft()
    return navigate(target)
  }
  return {
    ...result,
    ready: result,
    query,
    draft,
    collections: draftChoices.collections,
    draftFilters: draftChoices.filters,
    draftNavigation: draftChoices.navigation,
    draftFiltersPending: computed(
      () =>
        draftChoices.pending.value ||
        (result.status.value === 'pending' &&
          previousMetadata.value?.scope !== metadataScope()),
    ),
    draftFiltersError: draftChoices.error,
    refreshDraftFilters: () => draftChoices.refresh(true),
    selectCategory: (category: string) => {
      draft.value.category = category
    },
    resetDraft,
    restoreDraft,
    apply,
    remove,
    sort,
    reset,
    resetFilters,
    pageLink: (page: number) => {
      const next = { ...query.value }
      delete next.page
      return catalogLocation(route.path, {
        ...next,
        ...(page > 1 ? { page: String(page) } : {}),
      })
    },
  }
}
