import AxeBuilder from './approvedAccessibility'
import { mockAdminBaseline } from './adminBaselineApi'
import { createDeferredApiRequests } from './deferredApi'
import { expect, test } from './fixtures'

const endpoint = '/api/v1/admin/analytics/monthly-report'
const tabName = 'Ежемесячные отчёты'
const pickerName = /^Месяц отчёта:/

function reportFixture(month: string, lastDay: number, active = true) {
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

test('reports separate creation and payment dates and can select a past month', async ({
  page,
}, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-11-30T21:05:00Z'))
  await mockAdminBaseline(page)
  const months: string[] = []
  await page.route(`**${endpoint}?*`, (route) => {
    const month = new URL(route.request().url()).searchParams.get('month')!
    months.push(month)
    return route.fulfill({
      json: { data: reportFixture(month, month === '2026-12' ? 31 : 29) },
    })
  })

  await page.goto('/')
  const monthlyTab = page.getByRole('tab', { name: tabName })
  const orders = page.getByRole('tab', { name: 'Статистика заказов' })
  await expect(orders).toHaveAttribute('aria-selected', 'true')
  expect(months).toEqual([])
  const paidSales = page.getByRole('tab', { name: 'Оплаченные продажи' })
  await paidSales.press('ArrowRight')
  await expect(monthlyTab).toBeFocused()

  const report = page.getByRole('tabpanel', { name: tabName })
  const table = report.getByRole('table', { name: 'Показатели по дням' })
  const picker = report.getByRole('button', { name: pickerName })
  await expect(picker).toContainText('декабрь 2026')
  await expect(picker).toHaveAccessibleName('Месяц отчёта: декабрь 2026')
  await expect(table.getByRole('row')).toHaveCount(32)
  expect(months).toEqual(['2026-12'])
  await expect(
    report.getByRole('heading', { name: 'Заказы по дате создания' }),
  ).toBeVisible()
  await expect(
    report.getByRole('heading', { name: 'Продажи по дате оплаты' }),
  ).toBeVisible()
  await expect(table.getByRole('row').nth(1).getByRole('rowheader')).toHaveText(
    '1 дек.',
  )
  await expect(table.getByRole('row').nth(1).getByRole('cell')).toHaveText([
    '0',
    '2',
    /2\s000\s000\s000\s000\s000\s000,01\s₽/,
  ])
  await expect(table.getByRole('row').nth(2).getByRole('cell')).toHaveText([
    '3',
    '0',
    /0,00\s₽/,
  ])

  await expect(report.getByRole('status')).toHaveText('Отчёт обновлён.')
  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width)
    await expect(table).toBeVisible()
    if (width === 320 || width === 1280) {
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.screenshot({
        path: testInfo.outputPath(`monthly-report-${width}.png`),
        animations: 'disabled',
      })
      if (width === 320) {
        const tableRegion = report.getByRole('region', {
          name: 'Показатели по дням',
        })
        await report
          .getByRole('heading', { name: 'Показатели по дням' })
          .evaluate((heading) => heading.scrollIntoView({ block: 'center' }))
        await page.screenshot({
          path: testInfo.outputPath('monthly-report-table-320.png'),
          animations: 'disabled',
        })
        await tableRegion.evaluate((region) =>
          region.focus({ preventScroll: true }),
        )
        await tableRegion.press('ArrowRight')
        await expect
          .poll(() => tableRegion.evaluate((region) => region.scrollLeft))
          .toBeGreaterThan(0)
        await tableRegion.evaluate((region) => {
          region.scrollLeft = region.scrollWidth
        })
        await page.screenshot({
          path: testInfo.outputPath('monthly-report-table-320-scrolled.png'),
          animations: 'disabled',
        })
      }
    }
  }
  await picker.press('Enter')
  const calendar = page.getByRole('region', {
    name: /Месяц отчёта: .*: выбор месяца/,
  })
  await expect(calendar).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.screenshot({
    path: testInfo.outputPath('monthly-report-picker.png'),
    animations: 'disabled',
  })
  const year = calendar.getByRole('textbox', { name: 'Год' })
  await year.press('Escape')
  await expect(picker).toBeFocused()
  await picker.press('Enter')
  await year.fill('2024')
  await calendar
    .getByRole('button', { name: 'Февраль', exact: true })
    .press('Enter')
  await expect(picker).toBeFocused()
  await expect(picker).toContainText('февраль 2024')
  await expect(picker).toHaveAccessibleName('Месяц отчёта: февраль 2024')
  await expect(table.getByRole('row')).toHaveCount(30)
  await expect(table.getByRole('row').last()).toContainText('29 февр.')
  expect(months).toEqual(['2026-12', '2024-02'])
})

test('switches months while loading and retries an error with focus restored', async ({
  page,
  browserIssueGuard,
}, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-12-01T10:00:00Z'))
  await mockAdminBaseline(page)
  const pending = createDeferredApiRequests()
  const first = pending.defer('first')
  let attempts = 0
  browserIssueGuard.allowApiError(500, endpoint)
  await page.route(`**${endpoint}?*`, async (route) => {
    const month = new URL(route.request().url()).searchParams.get('month')!
    if (month === '2026-12') await pending.wait('first')
    if (month === '2026-11' && ++attempts === 1) {
      return route.fulfill({
        status: 500,
        json: { error: { message: 'Отчёт временно недоступен.' } },
      })
    }
    return route.fulfill({ json: { data: reportFixture(month, 30, false) } })
  })
  await page.goto('/')
  await page.getByRole('tab', { name: tabName }).click()
  const report = page.getByRole('tabpanel', { name: tabName })
  await expect(
    report.getByRole('status').filter({
      hasText: 'Загружаем отчёт…',
    }),
  ).toBeVisible()
  await first.requested
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.screenshot({
    path: testInfo.outputPath('monthly-report-loading.png'),
    animations: 'disabled',
  })
  const cancelled = page.waitForEvent('requestfailed', (request) => {
    const url = new URL(request.url())
    return (
      url.pathname === endpoint && url.searchParams.get('month') === '2026-12'
    )
  })
  const picker = report.getByRole('button', { name: pickerName })
  await picker.click()
  await page.getByRole('button', { name: 'Ноябрь', exact: true }).click()
  await cancelled
  await expect(report.getByRole('alert')).toHaveText(
    'Отчёт временно недоступен.',
  )
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.screenshot({
    path: testInfo.outputPath('monthly-report-error.png'),
  })
  await report.getByRole('button', { name: 'Повторить загрузку' }).click()
  await expect(
    report.getByRole('heading', { name: 'Отчёт за месяц' }),
  ).toBeFocused()
  await expect(
    report.getByRole('status').filter({
      hasText: 'В этом месяце нет заказов и оплат.',
    }),
  ).toBeVisible()
  await expect(report.getByRole('table')).toHaveCount(0)
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.screenshot({
    path: testInfo.outputPath('monthly-report-empty.png'),
  })
  first.release()
})
