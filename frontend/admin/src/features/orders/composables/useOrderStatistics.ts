import { useMonthlyStatistics } from '../../../composables/useMonthlyStatistics'
import { currentMoscowMonth } from '../../../utils/month'
import { subscribeAdminNotificationChanges } from '../../notifications/services/notificationChanges'
import { getOrderStatistics } from '../services/orders'

export function useOrderStatistics() {
  return useMonthlyStatistics({
    initialMonth: currentMoscowMonth(),
    load: getOrderStatistics,
    fallbackError: 'Не удалось загрузить статистику заказов.',
    subscribeToRefresh: subscribeAdminNotificationChanges,
  })
}
