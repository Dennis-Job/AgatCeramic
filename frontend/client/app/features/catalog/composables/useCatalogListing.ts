import { setResponseStatus } from 'h3'
import type { AsyncDataRequestStatus } from '#app'
import type { ComputedRef, Ref } from 'vue'
import type { CatalogQuery, StandaloneCatalog } from '../types/catalog'
import { useCatalogLoadMore } from './useCatalogLoadMore'

/** Keeps the previous list during updates and owns loading, errors and append focus. */
export function useCatalogListing(
  responseCatalog: Readonly<Ref<StandaloneCatalog | undefined>>,
  status: Readonly<Ref<AsyncDataRequestStatus>>,
  error: Readonly<Ref<{ statusCode?: number } | null | undefined>>,
  query: ComputedRef<CatalogQuery>,
  preview: () => boolean,
) {
  const previousCatalog = shallowRef(responseCatalog.value)
  watch(responseCatalog, (value) => {
    if (value) previousCatalog.value = value
  })
  const catalog = computed(() => responseCatalog.value || previousCatalog.value)
  const listingPending = computed(
    () => status.value === 'idle' || status.value === 'pending',
  )
  const invalidFilters = computed(() => error.value?.statusCode === 422)
  const showPageError = computed(
    () => !preview() && !catalog.value && error.value && !invalidFilters.value,
  )
  const more = useCatalogLoadMore(catalog, query, listingPending)
  const {
    products,
    loading: loadingMore,
    error: moreError,
    hasMore,
    total: listingTotal,
    nextPage,
    nextCount,
  } = more
  const loadingMessage = computed(() => {
    if (listingPending.value)
      return catalog.value ? 'Обновляем список товаров…' : 'Загружаем товары…'
    return loadingMore.value ? 'Загружаем ещё товары…' : ''
  })
  const moreControl = ref<HTMLElement | null>(null)
  const moreCounter = ref<HTMLElement | null>(null)
  watch(
    hasMore,
    async (value) => {
      if (import.meta.server || value || !loadingMore.value) return
      const active = document.activeElement
      if (active && moreControl.value?.contains(active)) {
        await nextTick()
        if (
          document.activeElement === document.body ||
          document.activeElement === active
        )
          moreCounter.value?.focus({ preventScroll: true })
      }
    },
    { flush: 'sync' },
  )
  function loadNext(event: MouseEvent) {
    if (
      event.button ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    )
      return
    event.preventDefault()
    void more.loadMore()
  }

  const event = useRequestEvent()
  if (event && error.value && !preview())
    setResponseStatus(event, invalidFilters.value ? 422 : 503)

  return {
    catalog,
    listingPending,
    invalidFilters,
    showPageError,
    products,
    loadingMore,
    moreError,
    hasMore,
    listingTotal,
    nextPage,
    nextCount,
    loadingMessage,
    moreControl,
    moreCounter,
    loadNext,
  }
}
