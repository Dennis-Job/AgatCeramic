import AxeBuilder from './approvedAccessibility'
import { mockAdminBaseline } from './adminBaselineApi'
import { createDeferredApiRequests } from './deferredApi'
import { expect, test } from './fixtures'
import { reportFixture } from './monthlyReportFixtures'
import { orderDashboardFixture } from './orderDashboardFixtures'

const endpoint = '/api/v1/admin/analytics/orders'
const monthlyEndpoint = '/api/v1/admin/analytics/monthly-report'
const pickerName = /^Месяц статистики/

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

test('shows a historical month in both dashboard tabs and keeps the selected month across periods', async ({
  page,
}, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-11-30T21:05:00Z'))
  await mockAdminBaseline(page)
  const months: string[] = []
  await page.route(`**${monthlyEndpoint}?*`, (route) => {
    const month = new URL(route.request().url()).searchParams.get('month')!
    months.push(month)
    return route.fulfill({ json: { data: reportFixture(month, 29) } })
  })

  await page.goto('/')
  const orders = page.getByRole('tabpanel', { name: 'Статистика заказов' })
  const orderPicker = orders.getByRole('button', { name: pickerName })
  const orderDays = orders
    .getByRole('region', { name: 'Заказы по дням' })
    .getByRole('listitem')
  const calendar = page.getByRole('region', {
    name: /^Месяц статистики.*выбор месяца/,
  })
  await expect(orderPicker).toContainText('декабрь 2026')
  await expect(orderDays).toHaveCount(3)
  expect(months).toEqual([])

  await orderPicker.press('Enter')
  await expect(calendar).toBeVisible()
  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBe(width)
    await expect(calendar).toBeInViewport({ ratio: 1 })
    if (width === 320 || width === 1280) {
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
      await page.screenshot({
        path: testInfo.outputPath(`dashboard-month-picker-${width}.png`),
        animations: 'disabled',
      })
    }
  }
  await calendar.getByRole('button', { name: 'Предыдущий год' }).press('Escape')
  await expect(orderPicker).toBeFocused()
  await orderPicker.press('Enter')
  await calendar.getByRole('textbox', { name: 'Год' }).fill('2024')
  await calendar
    .getByRole('button', { name: 'Февраль', exact: true })
    .press('Enter')
  await expect(orderPicker).toBeFocused()
  await expect(orderPicker).toContainText('февраль 2024')
  await expect(orderDays).toHaveCount(29)
  await expect(orderDays.nth(1)).toHaveText(/2 февр\..*3/)
  await expect(orderDays.last()).toHaveText(/29 февр\..*0/)
  await expect(
    orders.getByRole('heading', { name: 'Завершено' }).locator('..'),
  ).toContainText('1')
  expect(months).toEqual(['2024-02'])

  await page.getByRole('tab', { name: 'Оплаченные продажи' }).click()
  const sales = page.getByRole('tabpanel', { name: 'Оплаченные продажи' })
  const salesPicker = sales.getByRole('button', { name: pickerName })
  const salesDays = sales
    .getByRole('region', { name: 'Сумма оплат по дням' })
    .getByRole('listitem')
  await expect(salesPicker).toContainText('февраль 2024')
  await expect(salesDays).toHaveCount(29)
  await expect(salesDays.first()).toHaveText(
    /1 февр\..*2\s000\s000\s000\s000\s000\s000,01\s₽/,
  )
  await expect(salesDays.nth(1)).toHaveText(/2 февр\..*0,00\s₽/)
  await expect(
    sales.getByRole('heading', { name: 'Средний чек' }).locator('..'),
  ).toContainText('1 000 000 000 000 000 000,01 ₽')

  await sales.getByRole('radio', { name: 'Месяц' }).press('ArrowLeft')
  await expect(salesPicker).toBeHidden()
  await expect(salesDays).toHaveCount(4)
  await sales.getByRole('radio', { name: 'Неделя' }).press('Home')
  await expect(salesPicker).toBeHidden()
  await expect(
    sales.getByText('За этот период оплаченных заказов нет.'),
  ).toBeVisible()
  await sales.getByRole('radio', { name: 'Сегодня' }).press('End')
  await expect(salesPicker).toContainText('февраль 2024')
  await expect(salesDays).toHaveCount(29)

  await salesPicker.press('Enter')
  await calendar.getByRole('button', { name: 'Текущий месяц' }).press('Enter')
  await expect(salesPicker).toContainText('декабрь 2026')
  await expect(salesDays).toHaveCount(3)
  expect(new Set(months)).toEqual(new Set(['2024-02']))
})

test('supersedes a pending month, then retries a failed historical month', async ({
  page,
  browserIssueGuard,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-01T10:00:00Z'))
  await mockAdminBaseline(page)
  const pending = createDeferredApiRequests()
  const october = pending.defer('2026-10')
  let failed = false
  browserIssueGuard.allowApiError(500, monthlyEndpoint)
  await page.route(`**${monthlyEndpoint}?*`, async (route) => {
    const month = new URL(route.request().url()).searchParams.get('month')!
    await pending.wait(month)
    if (month === '2026-11' && !failed) {
      failed = true
      return route.fulfill({
        status: 500,
        json: { error: { message: 'Статистика месяца временно недоступна.' } },
      })
    }
    return route.fulfill({
      json: {
        data: reportFixture(
          month,
          month === '2026-10' ? 31 : 30,
          month === '2026-10',
        ),
      },
    })
  })

  await page.goto('/')
  const orders = page.getByRole('tabpanel', { name: 'Статистика заказов' })
  const picker = orders.getByRole('button', { name: pickerName })
  await picker.press('Enter')
  await page
    .getByRole('button', { name: 'Октябрь', exact: true })
    .press('Enter')
  await october.requested
  await expect(orders.getByText('Загружаем статистику заказов…')).toBeVisible()
  const cancelled = page.waitForEvent('requestfailed', (request) => {
    const url = new URL(request.url())
    return (
      url.pathname === monthlyEndpoint &&
      url.searchParams.get('month') === '2026-10'
    )
  })
  await picker.press('Enter')
  await page.getByRole('button', { name: 'Ноябрь', exact: true }).press('Enter')
  await cancelled
  october.release()
  await expect(orders.getByRole('alert')).toHaveText(
    'Статистика месяца временно недоступна.',
  )
  await expect(picker).toContainText('ноябрь 2026')
  await orders.getByRole('button', { name: 'Повторить загрузку' }).click()
  await expect(orders.getByText('За этот период заказов нет.')).toBeVisible()
  await expect(
    orders.getByRole('region', { name: 'Заказы по дням' }),
  ).toHaveCount(0)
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
