import AxeBuilder from './approvedAccessibility'
import { mockAdminBaseline } from './adminBaselineApi'
import { createDeferredApiRequests } from './deferredApi'
import { expect, test } from './fixtures'

const endpoint = '/api/v1/admin/analytics/catalog-sales'
const tabName = 'Продажи по каталогу'
const category =
  'Керамогранит для пола и стен в жилых и коммерческих помещениях'
const product = 'Керамогранит под натуральный камень с матовой поверхностью'
const sku = 'CERAMIC-600X1200-054'

function reportFixture(month: string, dimension: string, page = 1) {
  const categories =
    page === 1
      ? Array.from({ length: 25 }, (_, index) => ({
          id: index + 1,
          name: index === 0 ? category : `Категория ${index + 1}`,
          sku: null,
          quantity: null,
        }))
      : [{ id: 26, name: 'Мозаика', sku: null, quantity: null }]
  const rows =
    month === '2026-11'
      ? []
      : dimension === 'product'
        ? [{ id: 8, name: product, sku, quantity: 11 }]
        : dimension === 'brand'
          ? [{ id: null, name: 'Без бренда', sku: null, quantity: null }]
          : categories
  const total = rows.length && dimension === 'category' ? 26 : rows.length
  return {
    month,
    dimension,
    timezone: 'Europe/Moscow',
    start_date: `${month}-01`,
    end_date: `${month}-${month === '2026-11' ? 30 : 31}`,
    rows: rows.map((row) => ({
      ...row,
      orders_count: 7,
      sales_amount: '2000000000000000000.01',
    })),
    pagination: {
      current_page: page,
      last_page: total > 25 ? 2 : 1,
      per_page: 25,
      total,
      from: rows.length ? (page - 1) * 25 + 1 : null,
      to: rows.length ? Math.min(page * 25, total) : null,
    },
  }
}

test('switches sales dimensions, pages groups, and selects a separate Moscow month', async ({
  page,
}, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-11-30T21:05:00Z'))
  await mockAdminBaseline(page)
  const requests: string[] = []
  await page.route(`**${endpoint}?*`, (route) => {
    const query = new URL(route.request().url()).searchParams
    const month = query.get('month')!
    const dimension = query.get('dimension')!
    const currentPage = Number(query.get('page') ?? '1')
    requests.push(`${month}/${dimension}/${currentPage}`)
    return route.fulfill({
      json: { data: reportFixture(month, dimension, currentPage) },
    })
  })
  await page.route(
    '**/api/v1/admin/analytics/monthly-report?month=2026-12',
    (route) =>
      route.fulfill({
        json: {
          data: {
            month: '2026-12',
            timezone: 'Europe/Moscow',
            start_date: '2026-12-01',
            end_date: '2026-12-31',
            orders: { total: 0, new: 0, completed: 0, cancelled: 0 },
            paid_sales: { paid_orders: 0, paid_amount: '0.00' },
            days: [],
          },
        },
      }),
  )

  await page.goto('/')
  const orders = page.getByRole('tab', { name: 'Статистика заказов' })
  await expect(orders).toHaveAttribute('aria-selected', 'true')
  expect(requests).toEqual([])
  await orders.focus()
  await orders.press('End')
  await expect(page.getByRole('tab', { name: tabName })).toBeFocused()
  const report = page.getByRole('tabpanel', { name: tabName })
  const picker = report.getByRole('button', { name: /^Месяц продаж:/ })
  const categoryTable = report.getByRole('table', {
    name: 'Продажи по категориям',
  })
  await expect(picker).toHaveAccessibleName('Месяц продаж: декабрь 2026')
  await expect(report.getByText('Дата оплаты')).toContainText('(мск)')
  await expect(report.getByText('данные текущего каталога')).toBeVisible()
  const firstCategory = categoryTable.getByRole('row').nth(1)
  await expect(firstCategory.getByRole('rowheader')).toHaveText(category)
  await expect(firstCategory.getByRole('cell')).toHaveText([
    '7',
    /2\s000\s000\s000\s000\s000\s000,01\s₽/,
  ])
  await expect(
    report.getByRole('button', { name: 'Предыдущая страница' }),
  ).toBeDisabled()
  await page.screenshot({
    path: testInfo.outputPath('catalog-sales-categories-1280.png'),
    animations: 'disabled',
  })
  await report
    .getByRole('button', { name: 'Следующая страница' })
    .press('Enter')
  await expect(categoryTable.getByRole('rowheader')).toHaveText('Мозаика')
  await expect(
    report.getByRole('button', { name: 'Следующая страница' }),
  ).toBeDisabled()
  await expect(report.getByRole('heading', { name: tabName })).toBeFocused()

  await report.getByRole('radio', { name: 'Категории' }).press('ArrowRight')
  const brandTable = report.getByRole('table', { name: 'Продажи по брендам' })
  await expect(brandTable.getByRole('rowheader')).toHaveText('Без бренда')
  await report.getByRole('radio', { name: 'Бренды' }).press('ArrowRight')
  const productTable = report.getByRole('table', { name: 'Продажи по товарам' })
  await expect(productTable.getByRole('rowheader')).toContainText(product)
  await expect(
    productTable.getByText(`SKU ${sku}`, { exact: true }),
  ).toBeVisible()
  await expect(
    productTable.getByRole('columnheader', { name: 'Количество' }),
  ).toBeVisible()
  await expect(productTable.getByRole('cell')).toHaveText([
    '7',
    '11',
    /2\s000\s000\s000\s000\s000\s000,01\s₽/,
  ])
  await expect(report.getByText('данные текущего каталога')).toHaveCount(0)
  expect(requests).toEqual([
    '2026-12/category/1',
    '2026-12/category/2',
    '2026-12/brand/1',
    '2026-12/product/1',
  ])

  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width)
    await expect(productTable).toBeVisible()
    if (width === 320 || width === 1280) {
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    }
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.screenshot({
      path: testInfo.outputPath(`catalog-sales-products-${width}.png`),
      animations: 'disabled',
    })
  }
  await page.setViewportSize({ width: 320, height: 900 })
  const tableRegion = report.getByRole('region', { name: 'Продажи по товарам' })
  await tableRegion.focus()
  await tableRegion.press('ArrowRight')
  await expect
    .poll(() => tableRegion.evaluate((region) => region.scrollLeft))
    .toBeGreaterThan(0)
  await picker.press('Enter')
  await page.getByRole('button', { name: 'Ноябрь', exact: true }).press('Enter')
  await expect(picker).toBeFocused()
  await expect(
    report
      .getByRole('status', { name: '' })
      .filter({ hasText: 'В этом месяце нет оплаченных продаж.' }),
  ).toBeVisible()
  expect(requests.at(-1)).toBe('2026-11/product/1')
  await expect(report.getByRole('table')).toHaveCount(0)
  await page.screenshot({
    path: testInfo.outputPath('catalog-sales-empty-320.png'),
    animations: 'disabled',
  })
  await page.getByRole('tab', { name: 'Ежемесячные отчёты' }).click()
  await expect(
    page.getByRole('button', { name: 'Месяц отчёта: декабрь 2026' }),
  ).toBeVisible()
  await page.getByRole('tab', { name: tabName }).click()
  await expect(picker).toHaveAccessibleName('Месяц продаж: ноябрь 2026')
  await expect(report.getByRole('radio', { name: 'Товары' })).toBeChecked()
})

test('aborts stale sales requests and retries a report error', async ({
  page,
  browserIssueGuard,
}, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-12-01T10:00:00Z'))
  await mockAdminBaseline(page)
  const pending = createDeferredApiRequests()
  const first = pending.defer('categories')
  let brandAttempts = 0
  browserIssueGuard.allowApiError(500, endpoint)
  await page.route(`**${endpoint}?*`, async (route) => {
    const query = new URL(route.request().url()).searchParams
    const dimension = query.get('dimension')!
    if (dimension === 'category') await pending.wait('categories')
    if (dimension === 'brand' && ++brandAttempts === 1) {
      return route.fulfill({
        status: 500,
        json: { error: { message: 'Отчёт временно недоступен.' } },
      })
    }
    return route.fulfill({
      json: { data: reportFixture(query.get('month')!, dimension) },
    })
  })
  await page.goto('/')
  await page.getByRole('tab', { name: tabName }).click()
  const report = page.getByRole('tabpanel', { name: tabName })
  await first.requested
  const announcement = report.locator('p[role="status"]')
  await expect(announcement).toBeEmpty()
  await expect(
    report.getByRole('status').filter({ hasText: 'Загружаем продажи…' }),
  ).toBeVisible()
  await page.screenshot({
    path: testInfo.outputPath('catalog-sales-loading.png'),
  })
  const cancelled = page.waitForEvent('requestfailed', (request) => {
    const url = new URL(request.url())
    return (
      url.pathname === endpoint &&
      url.searchParams.get('dimension') === 'category'
    )
  })
  await report.getByRole('radio', { name: 'Категории' }).press('ArrowRight')
  await cancelled
  first.release()
  await expect(report.getByRole('alert')).toHaveText(
    'Отчёт временно недоступен.',
  )
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.screenshot({
    path: testInfo.outputPath('catalog-sales-error.png'),
  })
  await report
    .getByRole('button', { name: 'Повторить загрузку' })
    .press('Enter')
  await expect(report.getByRole('heading', { name: tabName })).toBeFocused()
  await expect(
    report.getByRole('table', { name: 'Продажи по брендам' }),
  ).toBeVisible()
  await expect(announcement).toHaveText('Продажи по брендам. Страница 1 из 1.')
  await expect(report.getByText(category, { exact: true })).toHaveCount(0)
})
