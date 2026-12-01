import { onScopeDispose, ref, watch } from 'vue'
import { getOrderDashboard } from '../services/orderDashboard'
import type {
  OrderDashboard,
  OrderDashboardPeriod,
} from '../types/orderDashboard'

export function useOrderDashboard(allowed: () => boolean) {
  const period = ref<OrderDashboardPeriod>('month')
  const dashboard = ref<OrderDashboard | null>(null)
  const loading = ref(false)
  const error = ref('')
  let activeRequest: AbortController | undefined

  async function refresh() {
    activeRequest?.abort()
    dashboard.value = null
    error.value = ''
    loading.value = allowed()
    if (!loading.value) return

    const request = new AbortController()
    activeRequest = request
    try {
      const result = await getOrderDashboard(period.value, request.signal)
      if (!request.signal.aborted) dashboard.value = result
    } catch (cause) {
      if (!request.signal.aborted)
        error.value =
          cause instanceof Error
            ? cause.message
            : 'Не удалось загрузить статистику заказов.'
    } finally {
      if (!request.signal.aborted) {
        activeRequest = undefined
        loading.value = false
      }
    }
  }

  watch([allowed, period], refresh, { immediate: true, flush: 'sync' })
  onScopeDispose(() => activeRequest?.abort())

  return { period, dashboard, loading, error, refresh }
}
