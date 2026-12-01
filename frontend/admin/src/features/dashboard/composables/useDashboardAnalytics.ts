import { onScopeDispose, ref, watch } from 'vue'
import { getDashboardAnalytics } from '../services/dashboardAnalytics'
import type {
  DashboardData,
  DashboardPeriod,
  DashboardTab,
} from '../types/dashboardAnalytics'

export function useDashboardAnalytics(
  allowed: () => boolean,
  selectedTab: () => DashboardTab,
) {
  const period = ref<DashboardPeriod>('month')
  const dashboard = ref<DashboardData | null>(null)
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
      const result = await getDashboardAnalytics(
        selectedTab(),
        period.value,
        request.signal,
      )
      if (!request.signal.aborted) dashboard.value = result
    } catch (cause) {
      if (!request.signal.aborted)
        error.value =
          cause instanceof Error
            ? cause.message
            : 'Не удалось загрузить статистику.'
    } finally {
      if (!request.signal.aborted) {
        activeRequest = undefined
        loading.value = false
      }
    }
  }

  watch([allowed, selectedTab, period], refresh, {
    immediate: true,
    flush: 'sync',
  })
  onScopeDispose(() => activeRequest?.abort())

  return { period, dashboard, loading, error, refresh }
}
