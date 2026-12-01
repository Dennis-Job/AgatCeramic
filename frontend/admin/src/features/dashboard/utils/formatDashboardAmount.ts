import { formatMoney } from '../../../utils/formatMoney'

export function formatDashboardAmount(amount: string): string {
  // Allow wrapping at digit groups while keeping the kopeks and currency together.
  return formatMoney(amount).replace(/[\u00a0\u202f](?=\d)/g, ' ')
}
