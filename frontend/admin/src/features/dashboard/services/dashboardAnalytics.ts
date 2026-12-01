import { apiData } from '../../../services/api'
import type {
  DashboardData,
  DashboardPeriod,
  DashboardTab,
  OrderDashboard,
  PaidSalesDashboard,
} from '../types/dashboardAnalytics'

export async function getDashboardAnalytics(
  tab: DashboardTab,
  period: DashboardPeriod,
  signal: AbortSignal,
): Promise<DashboardData> {
  const url = `/admin/analytics/${tab}?period=${period}`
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
