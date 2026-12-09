import { useMonthlyStatistics } from '../../../composables/useMonthlyStatistics'
import { currentMoscowMonth } from '../../../utils/month'
import { subscribeAdminNotificationChanges } from '../../notifications/services/notificationChanges'
import { getContactStatistics } from '../services/contacts'

export function useContactStatistics() {
  return useMonthlyStatistics({
    initialMonth: currentMoscowMonth(),
    load: getContactStatistics,
    fallbackError: 'Не удалось загрузить статистику обращений.',
    subscribeToRefresh: subscribeAdminNotificationChanges,
  })
}
