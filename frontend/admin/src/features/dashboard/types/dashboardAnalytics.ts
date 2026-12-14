import type { PaginationMeta } from '../../../services/pagination'

export type DashboardPeriod = 'day' | 'week' | 'month'
export type DashboardTab =
  'orders' | 'paid-sales' | 'monthly-report' | 'catalog-sales'
export type CatalogSalesDimension = 'category' | 'brand' | 'product'

export type CatalogSalesSelection = {
  month: string
  dimension: CatalogSalesDimension
  page: number
}

export type DashboardQuery =
  | { tab: 'orders' | 'paid-sales'; period: DashboardPeriod; month?: string }
  | { tab: 'monthly-report'; month: string }
  | ({ tab: 'catalog-sales' } & CatalogSalesSelection)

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

export type CatalogSalesReport = {
  month: string
  dimension: CatalogSalesDimension
  timezone: 'Europe/Moscow'
  start_date: string
  end_date: string
  rows: {
    id: number | null
    name: string
    sku: string | null
    orders_count: number
    quantity: number | null
    sales_amount: string
  }[]
  pagination: PaginationMeta
}

export type DashboardData =
  | { tab: 'orders'; data: OrderDashboard }
  | { tab: 'paid-sales'; data: PaidSalesDashboard }
  | { tab: 'monthly-report'; data: MonthlyReport }
  | { tab: 'catalog-sales'; data: CatalogSalesReport }
