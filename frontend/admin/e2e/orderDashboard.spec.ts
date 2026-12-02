import AxeBuilder from './approvedAccessibility'
import { mockAdminBaseline } from './adminBaselineApi'
import { createDeferredApiRequests } from './deferredApi'
import { expect, test } from './fixtures'
import { orderDashboardFixture } from './orderDashboardFixtures'

const endpoint = '/api/v1/admin/analytics/orders'

test('shows order aggregates and daily counts, with keyboard period switching', async ({
  page,
}) => {
  await mockAdminBaseline(page)
  await page.goto('/')

  const analytics = page.getByRole('tabpanel', { name: 'Статистика заказов' })
  const chart = analytics.getByRole('region', { name: 'Заказы по дням' })
  await expect(analytics.getByRole('radio', { name: 'Месяц' })).toBeChecked()
  for (const [label, count] of [
    ['Всего заказов', '3'],
    ['Новые', '1'],
    ['Завершено', '0'],
    ['Отменено', '1'],
  ]) {
    const metric = analytics.getByRole('heading', { name: label, exact: true })
    await expect(
      metric.locator('..').getByText(count, { exact: true }),
    ).toBeVisible()
  }
  await expect(chart.getByRole('listitem')).toHaveCount(3)
  await expect(chart.getByRole('listitem').nth(1)).toHaveText(/2 дек\..*3/)
  await expect(chart.getByRole('listitem').first()).toHaveText(/1 дек\..*0/)
  await expect(page.getByRole('link', { name: 'Все заказы' })).toHaveAttribute(
    'href',
    '/orders',
  )

  const month = analytics.getByRole('radio', { name: 'Месяц' })
  await month.focus()
  await month.press('ArrowLeft')
  await expect(analytics.getByRole('radio', { name: 'Неделя' })).toBeChecked()
  await expect(chart.getByRole('listitem')).toHaveCount(4)

  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width)
    await expect(chart).toBeVisible()
    await expect(chart.getByRole('listitem').first()).toHaveText(/30 нояб/)
    if (width === 320 || width === 1280)
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  }

  await analytics.getByRole('radio', { name: 'Неделя' }).press('ArrowLeft')
  await expect(analytics.getByRole('radio', { name: 'Сегодня' })).toBeChecked()
  await expect(analytics.getByText('За этот период заказов нет.')).toBeVisible()
})

test('switches periods while loading and recovers from an API error', async ({
  page,
  browserIssueGuard,
}) => {
  await mockAdminBaseline(page)
  const pending = createDeferredApiRequests()
  const first = pending.defer('month')
  let weekFailed = false
  browserIssueGuard.allowApiError(500, endpoint)

  await page.route(`**${endpoint}?*`, async (route) => {
    const period = new URL(route.request().url()).searchParams.get('period')!
    if (period === 'week' && !weekFailed) {
      weekFailed = true
      return route.fulfill({
        status: 500,
        json: { error: { message: 'Статистика заказов временно недоступна.' } },
      })
    }
    await pending.wait(period)
    return route.fulfill({ json: { data: orderDashboardFixture(period) } })
  })

  await page.goto('/')
  const analytics = page.getByRole('tabpanel', { name: 'Статистика заказов' })
  await expect(
    analytics.getByText('Загружаем статистику заказов…'),
  ).toBeVisible()
  await first.requested
  const cancelled = page.waitForEvent('requestfailed', (request) => {
    const url = new URL(request.url())
    return (
      url.pathname === endpoint && url.searchParams.get('period') === 'month'
    )
  })
  await analytics.getByRole('radio', { name: 'Месяц' }).press('ArrowLeft')
  await cancelled
  await expect(analytics.getByRole('alert')).toHaveText(
    'Статистика заказов временно недоступна.',
  )
  await analytics.getByRole('button', { name: 'Повторить загрузку' }).click()
  await expect(analytics.getByRole('radio', { name: 'Неделя' })).toBeFocused()
  await expect(analytics.getByRole('listitem')).toHaveCount(4)
  await expect(
    analytics.getByRole('status').filter({ hasText: 'Статистика обновлена.' }),
  ).toContainText('Всего заказов — 3.')
  first.release()
  await expect(analytics.getByRole('listitem')).toHaveCount(4)
})

for (const allowed of [false, true]) {
  test(`keeps dashboard and order-list permissions independent (${allowed})`, async ({
    page,
  }) => {
    await mockAdminBaseline(page)
    await page.route('**/api/v1/admin/auth/me', (route) =>
      route.fulfill({
        json: {
          data: {
            id: 1,
            name: 'Аналитик',
            email: 'analyst@example.test',
            status: 'active',
            permissions: [allowed ? 'analytics.view' : 'orders.view'],
          },
        },
      }),
    )
    let queries = 0
    await page.route(`**${endpoint}?*`, (route) => {
      queries++
      return route.fulfill({ json: { data: orderDashboardFixture() } })
    })
    await page.goto('/')
    await expect(
      page.getByRole('heading', { name: 'Обзор магазина' }),
    ).toBeVisible()
    if (allowed) {
      await expect(
        page.getByRole('region', { name: 'Заказы по дням' }),
      ).toBeVisible()
      await expect(page.getByRole('link', { name: 'Все заказы' })).toHaveCount(
        0,
      )
      expect(queries).toBe(1)
    } else {
      await expect(
        page.getByText('У вас нет доступа к аналитике.'),
      ).toBeVisible()
      await expect(
        page.getByRole('tab', { name: 'Оплаченные продажи' }),
      ).toHaveCount(0)
      await expect(
        page.getByRole('tab', { name: 'Ежемесячные отчёты' }),
      ).toHaveCount(0)
      await expect(
        page.getByRole('tab', { name: 'Продажи по каталогу' }),
      ).toHaveCount(0)
      await expect(page.getByRole('link', { name: 'Все заказы' })).toBeVisible()
      expect(queries).toBe(0)
    }
  })
}
