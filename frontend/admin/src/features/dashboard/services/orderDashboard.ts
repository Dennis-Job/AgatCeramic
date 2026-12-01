import { apiData } from '../../../services/api'
import type {
  OrderDashboard,
  OrderDashboardPeriod,
} from '../types/orderDashboard'

export function getOrderDashboard(
  period: OrderDashboardPeriod,
  signal: AbortSignal,
): Promise<OrderDashboard> {
  return apiData(`/admin/analytics/orders?period=${period}`, {
    signal,
    errorMessage: 'Не удалось загрузить статистику заказов.',
  })
}
