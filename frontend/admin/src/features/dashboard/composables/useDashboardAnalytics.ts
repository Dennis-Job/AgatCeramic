import { computed, onScopeDispose, ref, watch } from 'vue'
import { currentMoscowMonth } from '../../../utils/month'
import { getDashboardAnalytics } from '../services/dashboardAnalytics'
import type {
  CatalogSalesDimension,
  CatalogSalesSelection,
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
  const statisticsMonth = ref(month.value)
  const catalogSelection = ref<CatalogSalesSelection>({
    month: month.value,
    dimension: 'category',
    page: 1,
  })
  const catalogMonth = computed({
    get: () => catalogSelection.value.month,
    set: (selectedMonth: string) => {
      if (catalogSelection.value.month !== selectedMonth)
        catalogSelection.value = {
          ...catalogSelection.value,
          month: selectedMonth,
          page: 1,
        }
    },
  })
  const catalogDimension = computed({
    get: () => catalogSelection.value.dimension,
    set: (dimension: CatalogSalesDimension) => {
      if (catalogSelection.value.dimension !== dimension)
        catalogSelection.value = {
          ...catalogSelection.value,
          dimension,
          page: 1,
        }
    },
  })
  const query = computed<DashboardQuery>(() => {
    const tab = selectedTab()
    if (tab === 'catalog-sales') return { tab, ...catalogSelection.value }
    if (tab === 'monthly-report') return { tab, month: month.value }
    return {
      tab,
      period: period.value,
      month: period.value === 'month' ? statisticsMonth.value : undefined,
    }
  })
  const dashboard = ref<DashboardData | null>(null)
  const loading = ref(false)
  const error = ref('')
  let activeRequest: AbortController | undefined

  function selectCatalogPage(page: number) {
    if (catalogSelection.value.page !== page)
      catalogSelection.value = { ...catalogSelection.value, page }
  }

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
      if (request.signal.aborted) return

      if (result.tab === 'catalog-sales') {
        const { current_page, last_page } = result.data.pagination
        if (current_page > last_page) {
          selectCatalogPage(last_page)
          return
        }
      }
      dashboard.value = result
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

  return {
    period,
    month,
    statisticsMonth,
    catalogMonth,
    catalogDimension,
    selectCatalogPage,
    dashboard,
    loading,
    error,
    refresh,
  }
}
