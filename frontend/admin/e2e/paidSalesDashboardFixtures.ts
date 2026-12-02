import { orderDashboardFixture } from './orderDashboardFixtures'

const zero = { paid_orders: 0, paid_amount: '0.00' }
const previousMonthDay = { paid_orders: 1, paid_amount: '0.01' }
const week = { paid_orders: 3, paid_amount: '2000000000000000000.02' }
const paid = { paid_orders: 2, paid_amount: '2000000000000000000.01' }

export function paidSalesDashboardFixture(period = 'month') {
  const { days, ...dashboard } = orderDashboardFixture(period)
  const totals = period === 'day' ? zero : period === 'week' ? week : paid

  return {
    ...dashboard,
    totals,
    days: days.map(({ date }) => {
      if (date === '2026-11-30') return { date, ...previousMonthDay }
      return { date, ...(date === '2026-12-02' ? paid : zero) }
    }),
  }
}
