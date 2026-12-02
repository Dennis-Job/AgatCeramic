import { apiData } from '../../../services/api'
import { withPage } from '../../../services/pagination'
import type {
  CatalogSalesReport,
  DashboardData,
  DashboardQuery,
  MonthlyReport,
  OrderDashboard,
  PaidSalesDashboard,
} from '../types/dashboardAnalytics'

export async function getDashboardAnalytics(
  query: DashboardQuery,
  signal: AbortSignal,
): Promise<DashboardData> {
  const { tab } = query
  if (tab === 'catalog-sales') {
    const params = new URLSearchParams({
      month: query.month,
      dimension: query.dimension,
    })
    withPage(params, { page: query.page })
    const data = await apiData<CatalogSalesReport>(
      `/admin/analytics/catalog-sales?${params}`,
      { signal, errorMessage: 'Не удалось загрузить продажи по каталогу.' },
    )
    return { tab, data }
  }
  if (tab === 'monthly-report') {
    const data = await apiData<MonthlyReport>(
      `/admin/analytics/monthly-report?month=${encodeURIComponent(query.month)}`,
      { signal, errorMessage: 'Не удалось загрузить ежемесячный отчёт.' },
    )
    return { tab, data }
  }

  const url = `/admin/analytics/${tab}?period=${query.period}`
  if (tab === 'paid-sales') {
    const data = await apiData<PaidSalesDashboard>(url, {
      signal,
      errorMessage: 'Не удалось загрузить оплаченные продажи.',
    })
    return { tab, data }
  }

  const data = await apiData<OrderDashboard>(url, {
    signal,
    errorMessage: 'Не удалось загрузить статистику заказов.',
  })
  return { tab, data }
}
