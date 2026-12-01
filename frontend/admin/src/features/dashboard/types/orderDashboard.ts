export type OrderDashboardPeriod = 'day' | 'week' | 'month'

type OrderDashboardCounts = {
  total: number
  new: number
  completed: number
  cancelled: number
}

export type OrderDashboardDay = OrderDashboardCounts & { date: string }

export type OrderDashboard = {
  period: OrderDashboardPeriod
  timezone: 'Europe/Moscow'
  start_date: string
  end_date: string
  totals: OrderDashboardCounts
  days: OrderDashboardDay[]
}
