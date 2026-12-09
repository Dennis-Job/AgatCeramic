import { computed } from 'vue'
import { useAuthStore } from '../../../stores/auth'
import { formatMoney } from '../../../utils/formatMoney'
import type { OrderSummary } from '../types/order.types'
import { useOrderAssignees } from './useOrderAssignees'
import { useOrderCommands } from './useOrderCommands'
import { useOrderDetails } from './useOrderDetails'
import { orderPaymentOptions } from './useOrderPayment'
import { useOrderStatusCounts } from './useOrderStatusCounts'
import { useOrdersList } from './useOrdersList'

export { orderPaymentOptions } from './useOrderPayment'

export function useOrdersWorkspace() {
  const queueCounts = useOrderStatusCounts()
  const auth = useAuthStore()
  const { loadStatuses, loadInitial, reload, ...list } = useOrdersList()
  const details = useOrderDetails()
  const canManage = computed(() => auth.hasPermission('orders.manage'))
  const assignment = useOrderAssignees(canManage, details.selected)
  const canManageStatus = computed(
    () =>
      canManage.value &&
      list.statusReady.value &&
      !list.statusLoading.value &&
      !list.statusError.value,
  )
  const canManagePayment = computed(() => auth.hasPermission('payments.manage'))
  const { resetAction, resetDrafts, syncDrafts, ...commands } =
    useOrderCommands(details, reload, {
      canManage,
      canManageStatus,
      canManagePayment,
      canAssign: assignment.canAssign,
    })

  function clearSelection(): void {
    details.clearSelection()
    resetDrafts()
  }

  async function selectOrder(order: Pick<OrderSummary, 'id'>): Promise<void> {
    if (details.isSelected(order.id)) resetAction()
    else clearSelection()
    await details.selectOrder(order.id, syncDrafts)
  }

  async function initialize(): Promise<void> {
    const counts = queueCounts.refreshStatusCounts()
    const candidates = assignment.load()
    await loadStatuses()
    await Promise.all([loadInitial(), candidates, counts])
  }

  const date = (value: string | null): string =>
    value ? new Date(value).toLocaleString('ru-RU') : '—'
  const paymentName = (code: string): string =>
    orderPaymentOptions.find((item) => item.value === code)?.label ?? code

  return {
    ...queueCounts,
    ...list,
    ...commands,
    selected: details.selected,
    history: details.activity.history,
    comments: details.activity.comments,
    detailLoading: details.detailLoading,
    detailError: details.detailError,
    assigneeReady: assignment.ready,
    assigneeError: assignment.error,
    assigneeOptions: assignment.options,
    assigneeFilterOptions: assignment.filterOptions,
    loadAssignees: assignment.load,
    canAssign: assignment.canAssign,
    canManage,
    canManageStatus,
    canManagePayment,
    paymentEditOptions: orderPaymentOptions.slice(1),
    date,
    amount: formatMoney,
    paymentName,
    selectOrder,
    clearSelection,
    initialize,
  }
}
