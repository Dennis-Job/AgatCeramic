import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { usePaginatedCollection } from '../../../composables/usePaginatedCollection'
import {
  getSeoAiDraftsAvailability,
  getSeoMetadata,
  listSeoEntities,
  saveSeoMetadata,
} from '../services/seoMetadata'
import type {
  SeoAiDraft,
  SeoEntity,
  SeoEntityDetail,
  SeoEntityType,
  SeoMetadataFields,
} from '../types/seo.types'

export const entityTypes = [
  { value: 'product', label: 'Товары' },
  { value: 'category', label: 'Категории' },
  { value: 'brand', label: 'Бренды' },
] satisfies { value: SeoEntityType; label: string }[]

export function seoEntityType(value: unknown): SeoEntityType {
  return entityTypes.find((item) => item.value === value)?.value ?? 'product'
}

const blankFields = (): SeoMetadataFields => ({
  title: null,
  description: null,
  og_title: null,
  og_description: null,
  og_image_media_id: null,
  canonical_path: null,
  robots: null,
})

function normalize(fields: SeoMetadataFields): SeoMetadataFields {
  return {
    title: fields.title?.trim() || null,
    description: fields.description?.trim() || null,
    og_title: fields.og_title?.trim() || null,
    og_description: fields.og_description?.trim() || null,
    og_image_media_id: fields.og_image_media_id,
    canonical_path: fields.canonical_path?.trim() || null,
    robots: fields.robots ?? null,
  }
}

export function useSeoWorkspace(initialType: SeoEntityType = 'product') {
  const type = ref(initialType)
  const search = ref('')
  const searchPending = ref(false)
  const list = usePaginatedCollection<SeoEntity>('Не удалось загрузить список.')
  const selected = ref<SeoEntity | null>(null)
  const detail = ref<SeoEntityDetail | null>(null)
  const form = ref<SeoMetadataFields>(blankFields())
  const detailLoading = ref(false)
  const detailError = ref('')
  const saving = ref(false)
  const saveError = ref('')
  const success = ref('')
  const aiDraftsAvailable = ref(false)
  const availabilityRequest = new AbortController()
  let searchTimer: ReturnType<typeof setTimeout> | undefined
  let detailRequest: AbortController | undefined

  const hasFields = computed(() =>
    Object.values(normalize(form.value)).some((value) => value !== null),
  )
  const dirty = computed(
    () =>
      selected.value !== null &&
      detail.value !== null &&
      JSON.stringify(normalize(form.value)) !==
        JSON.stringify(normalize(detail.value.seo)),
  )

  async function loadAiDraftsAvailability(): Promise<void> {
    try {
      const result = await getSeoAiDraftsAvailability(
        availabilityRequest.signal,
      )
      if (!availabilityRequest.signal.aborted)
        aiDraftsAvailable.value = result?.available === true
    } catch {
      // SEO editing remains available if the optional capability cannot be loaded.
    }
  }

  function loadList(page = 1) {
    clearTimeout(searchTimer)
    searchPending.value = false
    const entityType = type.value
    const query = search.value.trim()
    return list.load(page, (requestedPage) =>
      listSeoEntities(entityType, requestedPage, query),
    )
  }

  function changeType(value: string): boolean {
    const next = entityTypes.find((item) => item.value === value)
    if (!next || type.value === next.value || !confirmDiscard()) return false
    detailRequest?.abort()
    selected.value = null
    detail.value = null
    detailError.value = ''
    detailLoading.value = false
    type.value = next.value
    search.value = ''
    void loadList()
    return true
  }

  watch(
    () => search.value.trim(),
    () => {
      clearTimeout(searchTimer)
      searchPending.value = true
      searchTimer = setTimeout(() => void loadList(), 350)
    },
    { flush: 'sync' },
  )

  async function loadDetail(): Promise<void> {
    if (!selected.value) return
    detailRequest?.abort()
    const request = new AbortController()
    detailRequest = request
    detailLoading.value = true
    detailError.value = ''
    detail.value = null
    saveError.value = ''
    success.value = ''
    try {
      const response = await getSeoMetadata(
        type.value,
        selected.value.id,
        request.signal,
      )
      if (request.signal.aborted) return
      detail.value = response
      form.value = normalize(response.seo)
    } catch (reason) {
      if (!request.signal.aborted)
        detailError.value =
          reason instanceof Error
            ? reason.message
            : 'Не удалось загрузить SEO-метаданные.'
    } finally {
      if (!request.signal.aborted) detailLoading.value = false
    }
  }

  function openEditor(entity: SeoEntity): boolean {
    if (selected.value?.id === entity.id) return true
    if (!confirmDiscard()) return false
    selected.value = entity
    void loadDetail()
    return true
  }

  watch(list.items, (items) => {
    if (selected.value === null && items[0]) openEditor(items[0])
  })

  function confirmDiscard(): boolean {
    return (
      !saving.value &&
      (!dirty.value ||
        window.confirm('Есть несохранённые изменения SEO. Отменить их?'))
    )
  }

  function clearFields(): void {
    form.value = blankFields()
    saveError.value = ''
    success.value = ''
  }

  function applyAiDraft(draft: SeoAiDraft): boolean {
    if (!detail.value || saving.value || !aiDraftsAvailable.value) return false

    const current = normalize(form.value)
    const saved = detail.value.seo
    const replacesUnsavedText = (['title', 'description'] as const).some(
      (field) =>
        current[field] !== saved[field] && current[field] !== draft[field],
    )
    if (
      replacesUnsavedText &&
      !window.confirm(
        'Заменить несохранённый заголовок или описание вариантом ИИ?',
      )
    )
      return false

    form.value.title = draft.title
    form.value.description = draft.description
    saveError.value = ''
    success.value = ''
    return true
  }

  async function save(): Promise<void> {
    if (!dirty.value || !selected.value || saving.value) return
    saving.value = true
    saveError.value = ''
    success.value = ''
    try {
      const response = await saveSeoMetadata(
        type.value,
        selected.value.id,
        normalize(form.value),
      )
      detail.value = response
      form.value = normalize(response.seo)
      success.value = hasFields.value
        ? 'Метаданные сохранены.'
        : 'Переопределения SEO удалены.'
    } catch (reason) {
      saveError.value =
        reason instanceof Error
          ? reason.message
          : 'Не удалось сохранить SEO-метаданные.'
    } finally {
      saving.value = false
    }
  }

  onBeforeUnmount(() => {
    clearTimeout(searchTimer)
    detailRequest?.abort()
    availabilityRequest.abort()
  })

  return {
    type,
    search,
    items: list.items,
    pagination: list.pagination,
    listLoading: computed(() => searchPending.value || list.loading.value),
    listError: list.error,
    loadList,
    reloadList: list.reload,
    changeType,
    selected,
    detail,
    form,
    detailLoading,
    detailError,
    saving,
    saveError,
    success,
    aiDraftsAvailable,
    loadAiDraftsAvailability,
    applyAiDraft,
    hasFields,
    dirty,
    openEditor,
    confirmDiscard,
    loadDetail,
    clearFields,
    save,
  }
}
