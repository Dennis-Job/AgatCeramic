import { apiData } from '../../../services/api'
import type {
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
