export type OrderItem = {
  product_id: number | null
  product_name: string
  product_sku: string | null
  unit_price: string
  quantity: number
  line_total: string
}
export type OrderAssignee = { id: number; name: string }
export type OrderStatusCounts = Record<'new' | 'working' | 'shipped', number>
type OrderCustomer = { name: string | null; phone: string | null }

export type OrderSummary = {
  id: number
  order_number: string
  customer: OrderCustomer
  assignee: OrderAssignee | null
  status: string
  payment_status: string
  total_amount: string
  created_at: string | null
}

export type Order = OrderSummary & {
  customer: OrderCustomer & { email: string | null }
  delivery_address: string | null
  customer_comment: string | null
  assigned_at: string | null
  payment_amount: string | null
  payment_method: string | null
  payment_reference: string | null
  items: OrderItem[]
  paid_at: string | null
  completed_at: string | null
}
export type OrderStatus = {
  code: string
  name: string
  sort_order: number
  is_terminal: boolean
  is_selectable?: boolean
}
export type OrderHistory = {
  id: number
  from_status: string
  to_status: string
  actor: { id: number | null; name: string } | null
  occurred_at: string
}
export type OrderComment = {
  id: number
  body: string
  author: { id: number | null; name: string } | null
  created_at: string
}
export type OrderFilters = {
  search?: string
  status?: string
  statuses?: string[]
  payment_status?: string
  assignee_id?: string
  unassigned?: boolean
}
export type PaymentForm = {
  payment_status: string
  payment_amount: string
  payment_method: string
  payment_reference: string
  paid_at: string
}

export type OrderStatisticMetric = {
  count: number
  previous_count: number
  change_percent: number | null
}
export type OrderStatistics = {
  month: string
  previous_month: string
  timezone: string
  metrics: Record<
    'total' | 'new' | 'completed' | 'cancelled',
    OrderStatisticMetric
  >
}
