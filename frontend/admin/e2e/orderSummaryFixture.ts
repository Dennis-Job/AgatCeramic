import type { OrderSummary } from '../src/features/orders/types/order.types'

export function orderSummaryFixture(order: OrderSummary): OrderSummary {
  return {
    id: order.id,
    order_number: order.order_number,
    customer: { name: order.customer.name, phone: order.customer.phone },
    assignee: order.assignee,
    status: order.status,
    payment_status: order.payment_status,
    total_amount: order.total_amount,
    created_at: order.created_at,
  }
}
