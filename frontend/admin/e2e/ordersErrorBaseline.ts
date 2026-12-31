import { expect, type Page } from './fixtures'
import { createDeferredApiRequests } from './deferredApi'

export function deferOrdersErrorBaseline(page: Page) {
  const requests = createDeferredApiRequests()
  const counts = requests.defer('/admin/order-status-counts')
  const assignees = requests.defer('/admin/order-assignees')
  const statuses = requests.defer('/admin/order-statuses')
  const orders = requests.defer('/admin/order-summaries')
  const notifications = page.getByRole('complementary', {
    name: 'Уведомления',
    exact: true,
  })
  const retryNames = [
    'Повторить загрузку счётчиков заказов',
    'Повторить загрузку сотрудников',
    'Повторить загрузку заказов',
  ]

  async function ready(): Promise<void> {
    // Teleported notifications follow response completion order, not template order.
    // Keep every failure visible and match the approved stack before capturing it.
    for (const [index, request] of [counts, assignees].entries()) {
      await request.requested
      request.release()
      await expect(
        notifications.getByRole('button', {
          name: retryNames[index],
          exact: true,
        }),
      ).toBeVisible()
    }
    await statuses.requested
    statuses.release()
    await orders.requested
    orders.release()
    await expect(
      notifications.getByRole('button', { name: /^Повторить загрузку/ }),
    ).toHaveText(retryNames)
    await expect(
      page.getByRole('region', { name: 'Статистика заказов', exact: true }),
    ).toHaveAttribute('aria-busy', 'false')
  }

  return { requests, ready }
}
