import { computed, onScopeDispose, ref, watch, type UnwrapRef } from 'vue'
import { ApiError } from '../../../services/apiError'
import type { PaginationMeta } from '../../../services/pagination'
import { useAuthStore } from '../../../stores/auth'
import { getContacts } from '../../contacts/services/contacts'
import type { Contact } from '../../contacts/types/contact.types'
import { getOrders } from '../../orders/services/orders'
import type { OrderSummary } from '../../orders/types/order.types'
import { getNotificationCounts } from '../services/notificationCounts'
import { subscribeAdminNotificationChanges } from '../services/notificationChanges'

type Section = 'contacts' | 'orders'
const pageSize = 5
const emptyMeta = (): PaginationMeta => ({
  current_page: 1,
  last_page: 1,
  per_page: pageSize,
  total: 0,
})

export function useAdminNotifications() {
  const auth = useAuthStore()
  const canViewContacts = computed(() => auth.hasPermission('contacts.view'))
  const canViewOrders = computed(() => auth.hasPermission('orders.view'))
  const canView = computed(() => canViewContacts.value || canViewOrders.value)

  const counts = ref<Awaited<ReturnType<typeof getNotificationCounts>>>({})
  const contactsTotal = computed(() =>
    canViewContacts.value ? (counts.value.contacts ?? 0) : 0,
  )
  const ordersTotal = computed(() =>
    canViewOrders.value ? (counts.value.orders ?? 0) : 0,
  )
  const total = computed(() => contactsTotal.value + ordersTotal.value)

  const contacts = ref<Contact[]>([])
  const orders = ref<OrderSummary[]>([])
  const loading = ref(false)
  const error = ref('')
  const meta = ref(emptyMeta())
  const pages = { contacts: 1, orders: 1 }
  let activeSection: Section | undefined
  let countsRequest: AbortController | undefined
  let listRequest: AbortController | undefined
  let timer: ReturnType<typeof setInterval> | undefined
  let disposed = false

  function cancelList() {
    listRequest?.abort()
    listRequest = undefined
  }

  function clearList() {
    cancelList()
    contacts.value = []
    orders.value = []
    loading.value = false
    error.value = ''
    meta.value = emptyMeta()
  }

  async function refreshCounts(): Promise<void> {
    if (disposed || !canView.value || countsRequest) return
    const request = new AbortController()
    countsRequest = request
    try {
      const result = await getNotificationCounts(request.signal)
      if (!request.signal.aborted) counts.value = result
    } catch (failure) {
      // Keep the last known counts during a temporary outage.
      if (
        !request.signal.aborted &&
        failure instanceof ApiError &&
        (failure.status === 401 || failure.status === 403)
      )
        counts.value = {}
    } finally {
      if (countsRequest === request) countsRequest = undefined
    }
  }

  async function refreshList(): Promise<void> {
    const section = activeSection
    if (disposed || !section || listRequest) return
    const allowed = section === 'orders' ? canViewOrders : canViewContacts
    if (!allowed.value) return

    const request = new AbortController()
    listRequest = request
    loading.value = true
    error.value = ''

    try {
      while (!request.signal.aborted) {
        const page = pages[section]
        const options = { perPage: pageSize, ...(page > 1 ? { page } : {}) }
        const filter = { status: 'new' } as const
        const result =
          section === 'orders'
            ? { orders: await getOrders(filter, options, request.signal) }
            : { contacts: await getContacts(filter, options, request.signal) }
        if (request.signal.aborted) return
        const pagination = (result.orders ?? result.contacts).meta
        const lastPage = Math.max(1, pagination.last_page)
        if (page > lastPage) {
          pages[section] = lastPage
          continue
        }
        orders.value = result.orders?.data ?? []
        contacts.value = result.contacts?.data ?? []
        meta.value = pagination
        return
      }
    } catch {
      if (request.signal.aborted) return
      contacts.value = []
      orders.value = []
      meta.value = emptyMeta()
      error.value =
        section === 'orders'
          ? 'Не удалось загрузить заказы.'
          : 'Не удалось загрузить обращения.'
    } finally {
      if (listRequest === request) {
        listRequest = undefined
        loading.value = false
      }
    }
  }

  async function setActiveSection(section: Section | undefined): Promise<void> {
    if (activeSection === section) return
    activeSection = section
    clearList()
    await refreshList()
  }

  async function setPage(section: Section, page: number): Promise<void> {
    if (section !== activeSection || !Number.isInteger(page) || page < 1) return
    pages[section] = page
    cancelList()
    contacts.value = []
    orders.value = []
    await refreshList()
  }

  async function refresh(): Promise<void> {
    await Promise.all([refreshCounts(), refreshList()])
  }

  function reset() {
    clearInterval(timer)
    countsRequest?.abort()
    countsRequest = undefined
    counts.value = {}
    pages.contacts = 1
    pages.orders = 1
    clearList()
  }

  watch(
    [() => auth.user?.id, () => JSON.stringify(auth.user?.permissions ?? [])],
    () => {
      reset()
      if (canView.value) {
        void refresh()
        timer = setInterval(() => void refresh(), 30_000)
      }
    },
    { immediate: true, flush: 'sync' },
  )

  const unsubscribe = subscribeAdminNotificationChanges(() => {
    // A response started before the save cannot restore old counts or rows.
    countsRequest?.abort()
    countsRequest = undefined
    cancelList()
    void refresh()
  })

  onScopeDispose(() => {
    unsubscribe()
    disposed = true
    reset()
  })

  return {
    contacts,
    orders,
    contactsTotal,
    ordersTotal,
    total,
    loading,
    error,
    meta,
    setActiveSection,
    setPage,
    canViewContacts,
    canViewOrders,
    refresh,
  }
}

export type AdminNotificationState = UnwrapRef<
  ReturnType<typeof useAdminNotifications>
>
