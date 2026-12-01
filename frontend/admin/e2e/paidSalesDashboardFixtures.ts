import { orderDashboardFixture } from './orderDashboardFixtures'

const zero = { paid_orders: 0, paid_amount: '0.00' }
const paid = { paid_orders: 2, paid_amount: '2000000000000000000.01' }

export function paidSalesDashboardFixture(period = 'month') {
  const { days, ...dashboard } = orderDashboardFixture(period)

  return {
    ...dashboard,
    totals: period === 'day' ? zero : paid,
    days: days.map(({ date }) => ({
      date,
      ...(date === '2026-12-02' ? paid : zero),
    })),
  }
}
