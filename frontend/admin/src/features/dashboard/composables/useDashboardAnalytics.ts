import { computed, onScopeDispose, ref, watch } from 'vue'
import { currentMoscowMonth } from '../../../utils/month'
import { getDashboardAnalytics } from '../services/dashboardAnalytics'
import type {
  DashboardData,
  DashboardPeriod,
  DashboardQuery,
  DashboardTab,
} from '../types/dashboardAnalytics'

export function useDashboardAnalytics(
  allowed: () => boolean,
  selectedTab: () => DashboardTab,
) {
  const period = ref<DashboardPeriod>('month')
  const month = ref(currentMoscowMonth())
  const query = computed<DashboardQuery>(() => {
    const tab = selectedTab()
    return tab === 'monthly-report'
      ? { tab, month: month.value }
      : { tab, period: period.value }
  })
  const dashboard = ref<DashboardData | null>(null)
  const loading = ref(false)
  const error = ref('')
  let activeRequest: AbortController | undefined

  async function refresh() {
    activeRequest?.abort()
    activeRequest = undefined
    dashboard.value = null
    error.value = ''
    loading.value = allowed()
    if (!loading.value) return

    const request = new AbortController()
    activeRequest = request
    try {
      const result = await getDashboardAnalytics(query.value, request.signal)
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

  watch([allowed, query], refresh, {
    immediate: true,
    flush: 'sync',
  })
  onScopeDispose(() => activeRequest?.abort())

  return { period, month, dashboard, loading, error, refresh }
}
