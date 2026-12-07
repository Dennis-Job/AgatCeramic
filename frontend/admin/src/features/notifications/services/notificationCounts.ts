import { apiData } from '../../../services/api'

type NotificationCounts = { contacts?: number; orders?: number }

export function getNotificationCounts(signal: AbortSignal) {
  return apiData<NotificationCounts>('/admin/notification-counts', {
    signal,
    errorMessage: 'Не удалось загрузить счётчики уведомлений.',
  })
}
