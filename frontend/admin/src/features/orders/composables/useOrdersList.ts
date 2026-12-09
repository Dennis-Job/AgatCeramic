import { computed, ref, watch } from 'vue'
import { usePaginatedCollection } from '../../../composables/usePaginatedCollection'
import { getOrders, getOrderStatuses } from '../services/orders'
import type { OrderStatus, OrderSummary } from '../types/order.types'

export function useOrdersList() {
  const list = usePaginatedCollection<OrderSummary>(
    'Не удалось загрузить заказы.',
  )
  const initialMeta = { current_page: 1, last_page: 1, per_page: 25, total: 0 }
  const meta = computed(() => list.pagination.value ?? initialMeta)
  list.loading.value = true
  let listRequested = false

  const search = ref('')
  const status = ref('')
  const paymentStatus = ref('')
  const assigneeFilter = ref('')
  const statuses = ref<OrderStatus[]>([])
  const statusLoading = ref(false)
  const statusReady = ref(false)
  const statusError = ref('')
  const workingStatuses = computed(() =>
    statuses.value
      .filter(
        (item) => !item.is_terminal && !['new', 'shipped'].includes(item.code),
      )
      .map((item) => item.code),
  )
  const statusOptions = computed(() =>
    [
      { label: 'Все', value: '' },
      { label: 'Новые', value: 'new' },
      { label: 'В работе', value: 'working' },
      { label: 'В доставке', value: 'shipped' },
      { label: 'Завершённые', value: 'completed' },
      { label: 'Отменённые', value: 'cancelled' },
    ].filter(
      (item) =>
        item.value === '' ||
        (item.value === 'working'
          ? workingStatuses.value.length > 0
          : statuses.value.some((status) => status.code === item.value)),
    ),
  )

  const statusName = (code: string): string =>
    statuses.value.find((item) => item.code === code)?.name ?? code

  async function load(nextPage = 1): Promise<void> {
    listRequested = true
    const filters = {
      search: search.value,
      status: status.value === 'working' ? '' : status.value,
      ...(status.value === 'working'
        ? { statuses: workingStatuses.value }
        : {}),
      payment_status: paymentStatus.value,
      ...(assigneeFilter.value
        ? {
            assignee_id:
              assigneeFilter.value === 'unassigned' ? '' : assigneeFilter.value,
            unassigned: assigneeFilter.value === 'unassigned',
          }
        : {}),
    }
    await list.load(nextPage, (page) => getOrders(filters, { page }))
  }

  async function loadInitial(): Promise<void> {
    if (!listRequested) await load()
  }

  async function loadStatuses(): Promise<void> {
    statusError.value = ''
    statusReady.value = false
    statusLoading.value = true
    try {
      statuses.value = await getOrderStatuses()
      statusReady.value = true
    } catch (reason) {
      statusError.value =
        reason instanceof Error
          ? reason.message
          : 'Не удалось загрузить статусы.'
    } finally {
      statusLoading.value = false
    }
  }

  watch([status, paymentStatus, assigneeFilter], () => void load())

  return {
    orders: list.items,
    meta,
    loading: list.loading,
    error: list.error,
    search,
    status,
    paymentStatus,
    assigneeFilter,
    statuses,
    statusLoading,
    statusReady,
    statusError,
    statusOptions,
    statusName,
    load,
    loadInitial,
    loadStatuses,
    reload: list.reload,
  }
}
