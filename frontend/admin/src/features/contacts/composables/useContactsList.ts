import { computed, getCurrentScope, onScopeDispose, ref, watch } from 'vue'
import { usePaginatedCollection } from '../../../composables/usePaginatedCollection'
import { getContacts, getContactStatusCounts } from '../services/contacts'
import type { Contact, ContactStatusCounts } from '../types/contact.types'

export function useContactsList() {
  const list = usePaginatedCollection<Contact>(
    'Не удалось загрузить обращения.',
  )
  const search = ref('')
  const type = ref('')
  const status = ref('')
  const unassigned = ref(false)
  const assigneeFilter = ref('')
  const statusCounts = ref<ContactStatusCounts | null>(null)
  const countsError = ref('')
  const initialMeta = { current_page: 1, last_page: 1, per_page: 25, total: 0 }
  const meta = computed(() => list.pagination.value ?? initialMeta)
  list.loading.value = true
  let listRequested = false
  let countsRequest = 0
  let disposed = false
  if (getCurrentScope())
    onScopeDispose(() => {
      disposed = true
      countsRequest++
    })

  async function refreshStatusCounts(): Promise<void> {
    if (disposed) return
    const request = ++countsRequest
    countsError.value = ''
    try {
      const counts = await getContactStatusCounts()
      if (request === countsRequest) statusCounts.value = counts
    } catch (reason) {
      if (request !== countsRequest) return
      statusCounts.value = null
      countsError.value =
        reason instanceof Error
          ? reason.message
          : 'Не удалось загрузить счётчики обращений.'
    }
  }

  async function load(page = 1): Promise<void> {
    if (disposed) return
    listRequested = true
    const filters = {
      search: search.value,
      type: type.value,
      status: status.value,
      assignee_id:
        assigneeFilter.value && assigneeFilter.value !== 'unassigned'
          ? assigneeFilter.value
          : undefined,
      unassigned:
        assigneeFilter.value === 'unassigned' ||
        (!assigneeFilter.value && unassigned.value),
    }
    await list.load(page, (requestedPage) =>
      getContacts(filters, { page: requestedPage }),
    )
  }

  watch([type, status, unassigned, assigneeFilter], () => void load())

  return {
    contacts: list.items,
    loading: list.loading,
    error: list.error,
    meta,
    search,
    type,
    status,
    unassigned,
    assigneeFilter,
    statusCounts,
    countsError,
    load,
    reload: list.reload,
    loadInitial: () => (listRequested ? Promise.resolve() : load()),
    refreshStatusCounts,
  }
}
