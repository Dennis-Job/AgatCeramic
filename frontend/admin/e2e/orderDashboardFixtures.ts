const zero = { total: 0, new: 0, completed: 0, cancelled: 0 }
const totals = { total: 3, new: 1, completed: 0, cancelled: 1 }

export function orderDashboardFixture(period = 'month') {
  const first = period === 'day' ? 3 : 1
  const days = [
    { date: '2026-12-01', ...zero },
    { date: '2026-12-02', ...totals },
    { date: '2026-12-03', ...zero },
  ].slice(first - 1)

  return {
    period,
    timezone: 'Europe/Moscow',
    start_date: period === 'week' ? '2026-11-30' : days[0]!.date,
    end_date: '2026-12-03',
    totals: period === 'day' ? zero : totals,
    days: period === 'week' ? [{ date: '2026-11-30', ...zero }, ...days] : days,
  }
}
