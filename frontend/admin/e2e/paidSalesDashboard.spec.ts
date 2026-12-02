import AxeBuilder from './approvedAccessibility'
import { mockAdminBaseline } from './adminBaselineApi'
import { createDeferredApiRequests } from './deferredApi'
import { expect, test } from './fixtures'
import { paidSalesDashboardFixture } from './paidSalesDashboardFixtures'

const endpoint = '/api/v1/admin/analytics/paid-sales'

test('shows exact paid revenue, order counts and average order value by period', async ({
  page,
}) => {
  await mockAdminBaseline(page)
  let queries = 0
  await page.route(`**${endpoint}?*`, (route) => {
    queries++
    const period = new URL(route.request().url()).searchParams.get('period')!
    return route.fulfill({ json: { data: paidSalesDashboardFixture(period) } })
  })
  await page.goto('/')

  const orderTab = page.getByRole('tab', { name: 'Статистика заказов' })
  const salesTab = page.getByRole('tab', { name: 'Оплаченные продажи' })
  await expect(orderTab).toHaveAttribute('aria-selected', 'true')
  expect(queries).toBe(0)
  await orderTab.focus()
  await orderTab.press('ArrowRight')
  await expect(salesTab).toBeFocused()

  const sales = page.getByRole('tabpanel', { name: 'Оплаченные продажи' })
  const chart = sales.getByRole('region', { name: 'Сумма оплат по дням' })
  const revenue = sales.getByRole('heading', {
    name: 'Сумма оплат',
    exact: true,
  })
  const count = sales.getByRole('heading', { name: 'Оплачено заказов' })
  const average = sales.getByRole('heading', { name: 'Средний чек' })
  await expect(sales.getByRole('radio', { name: 'Месяц' })).toBeChecked()
  await expect(revenue.locator('..')).toContainText(
    '2 000 000 000 000 000 000,01 ₽',
  )
  await expect(
    count.locator('..').getByText('2', { exact: true }),
  ).toBeVisible()
  await expect(average.locator('..')).toContainText(
    '1 000 000 000 000 000 000,01 ₽',
  )
  await expect(sales.locator('p[role="status"]')).toContainText('Средний чек')
  await expect(chart.getByRole('listitem')).toHaveCount(3)
  await expect(chart.getByRole('listitem').nth(1)).toContainText(
    '2 000 000 000 000 000 000,01 ₽',
  )
  await expect(chart.getByRole('listitem').first()).toHaveText(
    /1 дек\..*0,00\s₽/,
  )

  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width)
    await expect(chart).toBeVisible()
    await expect(average).toBeVisible()
    const bar = chart
      .getByRole('listitem')
      .nth(1)
      .locator('[aria-hidden] > div')
    expect((await bar.boundingBox())?.width).toBeGreaterThan(0)
    if (width === 320 || width === 1280)
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  }

  await sales.getByRole('radio', { name: 'Месяц' }).press('ArrowLeft')
  await expect(sales.getByRole('radio', { name: 'Неделя' })).toBeChecked()
  await expect(average.locator('..')).toContainText(
    '666 666 666 666 666 666,67 ₽',
  )
  await sales.getByRole('radio', { name: 'Неделя' }).press('Home')
  await expect(sales.getByRole('radio', { name: 'Сегодня' })).toBeChecked()
  await expect(
    sales.getByText('За этот период оплаченных заказов нет.'),
  ).toBeVisible()
  await expect(revenue.locator('..')).toContainText('0,00 ₽')
  await expect(
    average.locator('..').getByText('—', { exact: true }),
  ).toBeVisible()
  await orderTab.click()
  await expect(
    page
      .getByRole('tabpanel', { name: 'Статистика заказов' })
      .getByRole('radio', { name: 'Сегодня' }),
  ).toBeChecked()
})

test('sales loading cancels on tab change and a failed request can be retried', async ({
  page,
  browserIssueGuard,
}) => {
  await mockAdminBaseline(page)
  const pending = createDeferredApiRequests()
  const first = pending.defer('first')
  let attempts = 0
  browserIssueGuard.allowApiError(500, endpoint)

  await page.route(`**${endpoint}?*`, async (route) => {
    attempts++
    if (attempts === 1) await pending.wait('first')
    if (attempts === 2) {
      return route.fulfill({
        status: 500,
        json: { error: { message: 'Статистика продаж временно недоступна.' } },
      })
    }
    return route.fulfill({ json: { data: paidSalesDashboardFixture() } })
  })

  await page.goto('/')
  const salesTab = page.getByRole('tab', { name: 'Оплаченные продажи' })
  const orderTab = page.getByRole('tab', { name: 'Статистика заказов' })
  await salesTab.click()
  const sales = page.getByRole('tabpanel', { name: 'Оплаченные продажи' })
  await expect(sales.getByText('Загружаем оплаченные продажи…')).toBeVisible()
  await first.requested
  const cancelled = page.waitForEvent(
    'requestfailed',
    (request) => new URL(request.url()).pathname === endpoint,
  )
  await orderTab.click()
  await cancelled
  await salesTab.click()
  await expect(sales.getByRole('alert')).toHaveText(
    'Статистика продаж временно недоступна.',
  )
  await sales.getByRole('button', { name: 'Повторить загрузку' }).click()
  await expect(sales.getByRole('radio', { name: 'Месяц' })).toBeFocused()
  await expect(
    sales.getByRole('region', { name: 'Сумма оплат по дням' }),
  ).toBeVisible()
  first.release()
})
