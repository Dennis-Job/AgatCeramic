import { onScopeDispose, ref } from 'vue'
import { useRecordActivity } from '../../../composables/useRecordActivity'
import { getOrder, getOrderComments, getOrderHistory } from '../services/orders'
import type { Order } from '../types/order.types'

type CurrentRequest = () => boolean
type DetailsLoaded = (order: Order, previousOrder: Order | null) => void

export function useOrderDetails() {
  const selected = ref<Order | null>(null)
  const activity = useRecordActivity(
    () => selected.value?.id,
    getOrderHistory,
    getOrderComments,
  )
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
    selected.value = null
    activity.replaceSnapshot()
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
      const snapshot = await activity.fetchSnapshot(id)
      if (!isCurrent()) return

      onLoaded(order, selected.value)
      activity.replaceSnapshot(snapshot)
      selected.value = order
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

  async function refreshAssignee(
    id: number,
    isCurrent: CurrentRequest,
  ): Promise<void> {
    try {
      const order = await getOrder(id)
      if (!isCurrent() || !selected.value) return
      selected.value = {
        ...selected.value,
        assignee: order.assignee,
        assigned_at: order.assigned_at,
      }
    } catch (reason) {
      if (isCurrent()) showDetailError(reason)
    }
  }

  return {
    selected,
    activity,
    detailLoading,
    detailError,
    captureRequest,
    isSelected,
    clearSelection,
    selectOrder,
    load,
    refreshAssignee,
  }
}
