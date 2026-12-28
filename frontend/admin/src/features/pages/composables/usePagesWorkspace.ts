import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { usePages } from './usePages'
import { getPage } from '../services/pages'
import type { ContentPage } from '../types/page.types'

export function usePagesWorkspace() {
  const pages = usePages()
  const route = useRoute()
  const router = useRouter()
  const deleting = ref<ContentPage | null>(null)
  const fetchedPage = ref<ContentPage | null>(null)
  const selectedLoading = ref(false)
  const selectedError = ref('')
  const previewRevision = ref(0)
  const isHomeSelected = computed(() => route.query.page === 'home')
  const selectedId = computed(() => {
    const value = route.query.page
    if (typeof value !== 'string' || !/^\d+$/.test(value)) return null
    return Number(value)
  })
  const selectedPage = computed(
    () =>
      fetchedPage.value ??
      pages.items.value.find((page) => page.id === selectedId.value),
  )
  function blocksSaved(page: ContentPage): void {
    previewRevision.value++
    fetchedPage.value = page
    const index = pages.items.value.findIndex((item) => item.id === page.id)
    if (index !== -1) pages.items.value[index] = page
  }
  let selectedRequest = 0

  watch(selectedPage, (page) => {
    if (page?.slug === 'home')
      void router.replace({
        path: '/content',
        query: { ...route.query, page: 'home' },
      })
  })

  watch(
    [selectedId, () => pages.pagination.value],
    async ([id, pagination], _, onCleanup) => {
      const request = ++selectedRequest
      onCleanup(() => selectedRequest++)
      fetchedPage.value = null
      selectedError.value = ''
      pages.publishError.value = ''
      selectedLoading.value = false
      if (
        id === null ||
        !pagination ||
        deleting.value?.id === id ||
        pages.items.value.some((page) => page.id === id)
      )
        return
      selectedLoading.value = true
      try {
        const result = await getPage(id)
        if (request === selectedRequest) fetchedPage.value = result
      } catch (reason) {
        if (request === selectedRequest)
          selectedError.value =
            reason instanceof Error
              ? reason.message
              : 'Не удалось загрузить страницу.'
      } finally {
        if (request === selectedRequest) selectedLoading.value = false
      }
    },
  )

  async function removeSelected(): Promise<void> {
    if (deleting.value && (await pages.remove(deleting.value))) {
      deleting.value = null
      await router.replace({
        path: '/content',
        query: { ...route.query, page: undefined },
      })
    }
  }

  async function submitPage(): Promise<void> {
    const saved = await pages.submit()
    if (saved) {
      blocksSaved(saved)
      await router.replace({
        path: '/content',
        query: { ...route.query, page: String(saved.id) },
      })
    }
  }

  async function publishSelected(withdraw = false): Promise<void> {
    if (!selectedPage.value) return
    const result = await pages.publish(selectedPage.value, withdraw)
    if (result && selectedId.value === result.id) fetchedPage.value = result
  }

  function confirmDelete(page: ContentPage): void {
    pages.deleteError.value = ''
    deleting.value = page
  }

  onMounted(() => pages.load())
  return {
    pages,
    deleting,
    fetchedPage,
    selectedLoading,
    selectedError,
    selectedId,
    selectedPage,
    isHomeSelected,
    previewRevision,
    blocksSaved,
    removeSelected,
    submitPage,
    publishSelected,
    confirmDelete,
  }
}
