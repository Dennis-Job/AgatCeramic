export function reportFixture(month: string, lastDay: number, active = true) {
  const counts = { total: 3, new: 1, completed: 1, cancelled: 0 }
  const payment = { paid_orders: 2, paid_amount: '2000000000000000000.01' }
  const noOrders = { total: 0, new: 0, completed: 0, cancelled: 0 }
  const noPayment = { paid_orders: 0, paid_amount: '0.00' }
  const date = (day: number) => `${month}-${String(day).padStart(2, '0')}`
  return {
    month,
    timezone: 'Europe/Moscow',
    start_date: date(1),
    end_date: date(lastDay),
    orders: active ? counts : noOrders,
    paid_sales: active ? payment : noPayment,
    days: Array.from({ length: lastDay }, (_, index) => ({
      date: date(index + 1),
      orders: active && index === 1 ? counts : noOrders,
      paid_sales: active && index === 0 ? payment : noPayment,
    })),
  }
}
