import { computed, onScopeDispose, ref } from 'vue'
import { getOrder, getOrderComments, getOrderHistory } from '../services/orders'
import type { Order, OrderComment, OrderHistory } from '../types/order.types'

type CurrentRequest = () => boolean
type DetailsLoaded = (order: Order, previousOrder: Order | null) => void

export function useOrderDetails() {
  const details = ref<{
    order: Order
    histories: OrderHistory[]
    comments: OrderComment[]
  } | null>(null)
  const selected = computed(() => details.value?.order ?? null)
  const histories = computed(() => details.value?.histories ?? [])
  const comments = computed(() => details.value?.comments ?? [])
  const detailLoading = ref(false)
  const detailError = ref('')
  let latestRequest = 0
  let selectedId: number | null = null

  onScopeDispose(() => {
    latestRequest++
  })

  function captureRequest(): CurrentRequest {
    // A command can finish after the drawer has moved to another order.
    const request = latestRequest
    return () => request === latestRequest
  }

  function isSelected(id: number): boolean {
    return id === selectedId
  }

  function clearSelection(): void {
    latestRequest++
    selectedId = null
    details.value = null
    detailError.value = ''
    detailLoading.value = false
  }

  function showDetailError(reason: unknown): void {
    detailError.value =
      reason instanceof Error
        ? reason.message
        : 'Не удалось загрузить детали заказа.'
  }

  async function load(
    id: number,
    isCurrent: CurrentRequest,
    onLoaded: DetailsLoaded,
  ): Promise<void> {
    detailLoading.value = true
    detailError.value = ''
    try {
      const order = await getOrder(id)
      if (!isCurrent()) return
      const [nextHistories, nextComments] = await Promise.all([
        getOrderHistory(id),
        getOrderComments(id),
      ])
      if (!isCurrent()) return

      onLoaded(order, selected.value)
      details.value = {
        order,
        histories: nextHistories,
        comments: nextComments,
      }
    } catch (reason) {
      if (isCurrent()) showDetailError(reason)
    } finally {
      if (isCurrent()) detailLoading.value = false
    }
  }

  async function selectOrder(
    id: number,
    onLoaded: DetailsLoaded,
  ): Promise<void> {
    selectedId = id
    latestRequest++
    await load(id, captureRequest(), onLoaded)
  }

  async function refreshComments(
    id: number,
    isCurrent: CurrentRequest,
  ): Promise<void> {
    const nextComments = await getOrderComments(id)
    if (isCurrent() && details.value) details.value.comments = nextComments
  }

  async function refreshAssignee(
    id: number,
    isCurrent: CurrentRequest,
  ): Promise<void> {
    try {
      const order = await getOrder(id)
      if (!isCurrent() || !details.value) return
      details.value.order = {
        ...details.value.order,
        assignee: order.assignee,
        assigned_at: order.assigned_at,
      }
    } catch (reason) {
      if (isCurrent()) showDetailError(reason)
    }
  }

  return {
    selected,
    histories,
    comments,
    detailLoading,
    detailError,
    captureRequest,
    isSelected,
    clearSelection,
    selectOrder,
    load,
    refreshComments,
    refreshAssignee,
  }
}
