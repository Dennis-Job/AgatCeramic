import { formatMoney } from '../../../utils/formatMoney'

export function formatDashboardAmount(amount: string): string {
  // Allow wrapping at digit groups while keeping the kopeks and currency together.
  return formatMoney(amount).replace(/[\u00a0\u202f](?=\d)/g, ' ')
}

export function formatDashboardAverageOrderValue(
  paidAmount: string,
  paidOrders: number,
): string {
  if (paidOrders === 0) return '—'

  const totalKopeks = BigInt(paidAmount.replace('.', ''))
  const orderCount = BigInt(paidOrders)
  // The API returns non-negative amounts with exactly two fractional digits.
  // Adding half the divisor rounds the integer quotient to the nearest kopeck.
  const averageKopeks = (totalKopeks + orderCount / 2n) / orderCount
  const digits = averageKopeks.toString().padStart(3, '0')
  return formatDashboardAmount(`${digits.slice(0, -2)}.${digits.slice(-2)}`)
}
