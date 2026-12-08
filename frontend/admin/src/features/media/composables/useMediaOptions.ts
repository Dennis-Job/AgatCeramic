import {
  computed,
  onScopeDispose,
  ref,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'
import { getMedia, getMediaById } from '../services/media'
import type { Media } from '../types/media.types'

type MediaOptionsConfig = {
  canBrowse: MaybeRefOrGetter<boolean>
  canReadSelection: MaybeRefOrGetter<boolean>
  selection: MaybeRefOrGetter<number | number[] | null>
  initialFiles?: () => Media[] | undefined
  eager?: boolean
  loadOptions?: () => Promise<Media[]>
}

export function useMediaOptions(
  kind: Media['kind'],
  config: MediaOptionsConfig,
) {
  const options = ref<Media[]>([])
  const known = ref(new Map<number, Media>())
  const loading = ref(false)
  const error = ref('')
  const selectionLoading = ref(false)
  const selectionError = ref('')
  const nextPage = ref<number | null>(null)
  const hasMore = computed(() => nextPage.value !== null)
  const selectedIds = computed(() => {
    const selection = toValue(config.selection)
    return Array.isArray(selection)
      ? selection
      : selection === null
        ? []
        : [selection]
  })
  const selectedFiles = computed(() =>
    selectedIds.value.flatMap((id) => known.value.get(id) ?? []),
  )
  let listRequest: AbortController | undefined
  let selectionRequest: AbortController | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let query: string | undefined
  let requestedPage = 1

  function remember(media: Media) {
    if (media.kind === kind) known.value.set(media.id, media)
  }

  function cancelListRequest() {
    clearTimeout(timer)
    listRequest?.abort()
  }

  async function loadPage(page: number) {
    if (!toValue(config.canBrowse)) return
    requestedPage = page
    const request = new AbortController()
    listRequest = request
    loading.value = true
    try {
      const result = config.loadOptions
        ? {
            data: await config.loadOptions(),
            meta: { current_page: 1, last_page: 1 },
          }
        : await getMedia(kind, { page, search: query, signal: request.signal })
      if (request.signal.aborted) return
      error.value = ''
      result.data.forEach(remember)
      const items = new Map(options.value.map((media) => [media.id, media]))
      result.data.forEach((media) => items.set(media.id, media))
      options.value = [...items.values()]
      const { current_page, last_page } = result.meta
      nextPage.value = current_page < last_page ? current_page + 1 : null
    } catch (reason) {
      if (!request.signal.aborted)
        error.value =
          reason instanceof Error
            ? reason.message
            : 'Не удалось загрузить файлы.'
    } finally {
      if (!request.signal.aborted) loading.value = false
    }
  }

  function search(value: string) {
    const term = value.trim()
    if (term === query || !toValue(config.canBrowse)) return
    cancelListRequest()
    query = term
    options.value = []
    nextPage.value = null
    error.value = ''
    loading.value = true
    if (term) timer = setTimeout(() => void loadPage(1), 250)
    else void loadPage(1)
  }

  function loadMore() {
    if (!loading.value && nextPage.value !== null) void loadPage(nextPage.value)
  }

  function retry() {
    if (!loading.value) void loadPage(requestedPage)
  }

  async function loadSelection() {
    selectionRequest?.abort()
    selectionError.value = ''
    if (toValue(config.canReadSelection)) {
      config.initialFiles?.()?.forEach((file) => {
        if (!known.value.has(file.id)) remember(file)
      })
    }
    const ids = [...new Set(selectedIds.value)].filter(
      (id) => !known.value.has(id),
    )
    selectionLoading.value = Boolean(
      ids.length && !config.loadOptions && toValue(config.canReadSelection),
    )
    if (!selectionLoading.value) return
    const request = new AbortController()
    selectionRequest = request
    const results = await Promise.allSettled(
      ids.map((id) => getMediaById(id, request.signal)),
    )
    if (request.signal.aborted) return
    results.forEach((result) => {
      if (result.status === 'fulfilled') remember(result.value)
    })
    if (ids.some((id) => !known.value.has(id)))
      selectionError.value = 'Не удалось загрузить выбранный файл.'
    selectionLoading.value = false
  }

  watch(
    [
      selectedIds,
      () => toValue(config.canReadSelection),
      () => config.initialFiles?.(),
    ],
    loadSelection,
    {
      immediate: true,
    },
  )
  watch(
    () => toValue(config.canBrowse),
    (enabled) => {
      if (enabled) {
        if (config.eager || config.loadOptions) search('')
        return
      }
      cancelListRequest()
      query = undefined
      options.value = []
      loading.value = false
      error.value = ''
      nextPage.value = null
    },
    { immediate: true },
  )
  watch(
    () => toValue(config.canReadSelection),
    (enabled) => {
      if (!enabled) known.value.clear()
    },
  )
  onScopeDispose(() => {
    cancelListRequest()
    selectionRequest?.abort()
  })

  return {
    options,
    loading,
    error,
    hasMore,
    selectedFiles,
    selectionLoading,
    selectionError,
    remember,
    search,
    loadMore,
    retry,
    loadSelection,
  }
}
