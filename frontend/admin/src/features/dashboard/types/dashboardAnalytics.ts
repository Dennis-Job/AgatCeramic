export type DashboardPeriod = 'day' | 'week' | 'month'
export type DashboardTab = 'orders' | 'paid-sales' | 'monthly-report'

export type DashboardQuery =
  | { tab: 'orders' | 'paid-sales'; period: DashboardPeriod }
  | { tab: 'monthly-report'; month: string }

type OrderDashboardCounts = {
  total: number
  new: number
  completed: number
  cancelled: number
}

type AnalyticsDashboard<Totals> = {
  period: DashboardPeriod
  timezone: 'Europe/Moscow'
  start_date: string
  end_date: string
  totals: Totals
  days: (Totals & { date: string })[]
}

type PaidSalesTotals = {
  paid_orders: number
  paid_amount: string
}

export type OrderDashboard = AnalyticsDashboard<OrderDashboardCounts>
export type PaidSalesDashboard = AnalyticsDashboard<PaidSalesTotals>
export type MonthlyReport = {
  month: string
  timezone: 'Europe/Moscow'
  start_date: string
  end_date: string
  orders: OrderDashboardCounts
  paid_sales: PaidSalesTotals
  days: {
    date: string
    orders: OrderDashboardCounts
    paid_sales: PaidSalesTotals
  }[]
}

export type DashboardData =
  | { tab: 'orders'; data: OrderDashboard }
  | { tab: 'paid-sales'; data: PaidSalesDashboard }
  | { tab: 'monthly-report'; data: MonthlyReport }
