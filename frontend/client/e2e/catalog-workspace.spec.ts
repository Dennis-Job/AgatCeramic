import { expect, test } from '@playwright/test'

test.beforeEach(async ({ request }) => {
  await request.get('http://127.0.0.1:8015/__scenario?name=standalone-default')
})

test('category navigation cancels a pending desktop price application', async ({
  page,
}) => {
  await page.goto('/catalog?category=tile')
  await expect(page.locator('.product-card')).toHaveCount(24)
  const requests: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.pathname === '/api/v1/catalog') requests.push(url.search)
  })
  await page.getByRole('complementary').getByLabel('Цена от').fill('120')
  await page
    .getByRole('navigation', { name: 'Категории каталога' })
    .getByRole('link', { name: 'Мозаика', exact: true })
    .evaluate((element: HTMLAnchorElement) => element.click())
  await expect(page).toHaveURL(/category=mosaic/)
  await page.waitForTimeout(500)
  await expect(page).not.toHaveURL(/price_from=/)
  await expect(
    page.getByRole('complementary').getByLabel('Цена от'),
  ).toHaveValue('')
  expect(requests.some((query) => query.includes('price_from='))).toBe(false)
})

test('leaving the catalog cancels pending desktop input without navigating back', async ({
  page,
}) => {
  await page.goto('/catalog?category=tile')
  await expect(page.locator('.product-card')).toHaveCount(24)
  const product = page.locator('.product-card h3 a').first()
  const target = await product.getAttribute('href')
  expect(target).toBeTruthy()
  const requests: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.pathname === '/api/v1/catalog') requests.push(url.search)
  })
  await page.getByRole('complementary').getByLabel('Цена от').fill('120')
  await product.evaluate((element: HTMLAnchorElement) => element.click())
  await expect(page).toHaveURL(target!)
  await page.waitForTimeout(500)
  await expect(page).toHaveURL(target!)
  expect(requests.some((query) => query.includes('price_from='))).toBe(false)
})

test('reopening a cancelled mobile draft restores applied category, price and flags', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 900 })
  await page.goto('/catalog?category=tile&price_from=120&in_stock=1')
  const appliedUrl = page.url()
  const count = await page.locator('.product-card').count()
  const opener = page.getByRole('button', { name: 'Фильтры', exact: true })
  await opener.click()
  const drawer = page.getByRole('dialog', { name: 'Фильтры каталога' })
  await drawer.getByRole('button', { name: 'Сантехника', exact: true }).click()
  await drawer.getByRole('button', { name: 'Ванны', exact: true }).click()
  await expect(drawer.getByLabel('Акрил', { exact: true })).toBeVisible()
  await drawer.getByLabel('Цена от').fill('250')
  await drawer.getByLabel('В наличии', { exact: true }).uncheck()
  await drawer.getByLabel('Акрил', { exact: true }).check()
  await drawer.getByRole('button', { name: 'Закрыть', exact: true }).click()
  await expect(drawer).toHaveCount(0)
  await expect(opener).toBeFocused()
  await expect(page).toHaveURL(appliedUrl)
  await expect(page.locator('.product-card')).toHaveCount(count)

  await opener.click()
  await expect(drawer.getByLabel('Цена от')).toHaveValue('120,00')
  await expect(drawer.getByLabel('В наличии', { exact: true })).toBeChecked()
  await expect(
    drawer.getByLabel('Серый', { exact: true }).first(),
  ).toBeVisible()
  await expect(drawer.getByLabel('Акрил', { exact: true })).toHaveCount(0)
  await expect(
    drawer.getByRole('button', { name: 'Плитка', exact: true }),
  ).toHaveAttribute('aria-current', 'true')
  await drawer.getByRole('button', { name: 'Закрыть', exact: true }).click()
  await expect(drawer).toHaveCount(0)
  await expect(opener).toBeFocused()
  await expect(page).toHaveURL(appliedUrl)
})

test('a failed listing update preserves applied URL and retries the same selection', async ({
  page,
}) => {
  await page.goto('/catalog?category=tile')
  await expect(page.locator('.product-card')).toHaveCount(24)
  let failing = true
  await page.route('**/api/v1/catalog?**', (route) => {
    if (
      failing &&
      new URL(route.request().url()).searchParams.get('in_stock') === '1'
    )
      return route.fulfill({ status: 503, json: {} })
    return route.continue()
  })
  await page
    .getByRole('complementary')
    .getByLabel('В наличии', { exact: true })
    .check()
  await expect(page).toHaveURL(/in_stock=1/)
  const appliedUrl = page.url()
  await expect(page.getByRole('alert')).toContainText(
    'Не удалось загрузить каталог',
  )
  await expect(page.locator('.product-card')).toHaveCount(0)
  failing = false
  await page
    .getByRole('button', { name: 'Повторить загрузку', exact: true })
    .click()
  await expect(page.locator('.product-card')).toHaveCount(14)
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page).toHaveURL(appliedUrl)
  await expect(
    page.getByRole('complementary').getByLabel('В наличии', { exact: true }),
  ).toBeChecked()
})
