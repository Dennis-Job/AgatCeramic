import { apiData } from '../../../services/api'
import { withPage } from '../../../services/pagination'
import { currentMoscowMonth } from '../../../utils/month'
import type {
  CatalogSalesReport,
  DashboardData,
  DashboardQuery,
  MonthlyReport,
  OrderDashboard,
  PaidSalesDashboard,
} from '../types/dashboardAnalytics'

const errorMessages = {
  orders: 'Не удалось загрузить статистику заказов.',
  'paid-sales': 'Не удалось загрузить оплаченные продажи.',
  'monthly-report': 'Не удалось загрузить ежемесячный отчёт.',
}

function getMonthlyReport(
  month: string,
  options: { signal: AbortSignal; errorMessage: string },
) {
  return apiData<MonthlyReport>(
    `/admin/analytics/monthly-report?month=${encodeURIComponent(month)}`,
    options,
  )
}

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
  const options = { signal, errorMessage: errorMessages[tab] }
  if (tab === 'monthly-report') {
    const data = await getMonthlyReport(query.month, options)
    return { tab, data }
  }
  if (query.month !== undefined && query.month !== currentMoscowMonth()) {
    const data = await getMonthlyReport(query.month, options)
    const { timezone, start_date, end_date, days } = data
    const range = { period: 'month' as const, timezone, start_date, end_date }
    if (tab === 'paid-sales') {
      return {
        tab,
        data: {
          ...range,
          totals: data.paid_sales,
          days: days.map(({ date, paid_sales }) => ({ date, ...paid_sales })),
        },
      }
    }
    return {
      tab,
      data: {
        ...range,
        totals: data.orders,
        days: days.map(({ date, orders }) => ({ date, ...orders })),
      },
    }
  }

  const url = `/admin/analytics/${tab}?period=${query.period}`
  if (tab === 'paid-sales') {
    const data = await apiData<PaidSalesDashboard>(url, options)
    return { tab, data }
  }

  const data = await apiData<OrderDashboard>(url, options)
  return { tab, data }
}
