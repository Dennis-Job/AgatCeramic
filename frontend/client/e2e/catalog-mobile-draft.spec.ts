import { expect, test } from '@playwright/test'

test.beforeEach(async ({ request, page }) => {
  await request.get('http://127.0.0.1:8015/__scenario?name=standalone-default')
  await page.setViewportSize({ width: 640, height: 900 })
})

test('plumbing discloses all children and only Apply commits category and filters', async ({
  page,
}, testInfo) => {
  await page.goto('/catalog')
  const original = page.url()
  await page.getByRole('button', { name: 'Фильтры', exact: true }).click()
  const drawer = page.getByRole('dialog', { name: 'Фильтры каталога' })
  const categories = drawer.getByRole('navigation', {
    name: 'Категории каталога',
  })
  const plumbing = categories.getByRole('button', {
    name: 'Сантехника',
    exact: true,
  })
  await expect(plumbing).toHaveAttribute('aria-expanded', 'false')
  await expect(
    categories.getByRole('button', { name: 'Ванны', exact: true }),
  ).toBeHidden()
  await plumbing.click()
  for (const name of [
    'Ванны',
    'Душевые кабины',
    'Раковины',
    'Смесители',
    'Унитазы',
  ])
    await expect(
      categories.getByRole('button', { name, exact: true }),
    ).toBeVisible()
  const textSize = await plumbing.evaluate(
    (el) => getComputedStyle(el).fontSize,
  )
  expect(textSize).toBe(
    await drawer
      .locator('.ui-checkbox')
      .first()
      .evaluate((el) => getComputedStyle(el).fontSize),
  )
  await categories.getByRole('button', { name: 'Ванны', exact: true }).click()
  await expect(drawer).toBeVisible()
  expect(page.url()).toBe(original)
  await expect(drawer.getByLabel('Акрил', { exact: true })).toBeVisible()
  await expect(page.locator('.product-card')).toHaveCount(24)
  await expect(page.locator('.product-card').first()).toContainText('Плитка 01')
  await drawer.getByLabel('Акрил', { exact: true }).check()
  await drawer.getByLabel('В наличии', { exact: true }).check()
  await page.screenshot({
    path: testInfo.outputPath('mobile-draft-plumbing.png'),
  })
  let release: () => void = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/v1/catalog?**', async (route) => {
    if (new URL(route.request().url()).searchParams.has('in_stock')) await held
    await route.continue()
  })
  const loading = page
    .getByRole('status')
    .filter({ hasText: 'Обновляем список товаров…' })
  try {
    await drawer.getByRole('button', { name: 'Применить', exact: true }).click()
    await expect(drawer).toHaveCount(0)
    await expect(page).toHaveURL(/category=bath/)
    await expect(page).toHaveURL(/in_stock=1/)
    await expect(loading).toBeInViewport()
    await expect(page.locator('.product-card')).toHaveCount(24)
    await page.screenshot({ path: testInfo.outputPath('mobile-updating.png') })
  } finally {
    release()
  }
  await expect(page.locator('.product-card')).toHaveCount(2)
  await expect(page.locator('.product-card').first()).toContainText('Ванна 01')
  await expect(loading).toBeHidden()
})

test('disclosure Escape returns to parent; closing and resetting drafts do not change results', async ({
  page,
}) => {
  await page.goto('/catalog?category=tile&price_from=120')
  const original = page.url()
  const opener = page.getByRole('button', { name: 'Фильтры', exact: true })
  await opener.click()
  const drawer = page.getByRole('dialog', { name: 'Фильтры каталога' })
  const plumbing = drawer.getByRole('button', {
    name: 'Сантехника',
    exact: true,
  })
  await plumbing.click()
  await drawer.getByRole('button', { name: 'Ванны', exact: true }).focus()
  await page.keyboard.press('Escape')
  await expect(drawer).toBeVisible()
  await expect(plumbing).toHaveAttribute('aria-expanded', 'false')
  await expect(plumbing).toBeFocused()
  await plumbing.click()
  await drawer.getByRole('button', { name: 'Ванны', exact: true }).click()
  await expect(drawer.getByLabel('Акрил', { exact: true })).toBeVisible()
  await expect(drawer.getByText('Цвет', { exact: true })).toHaveCount(0)
  await drawer
    .getByRole('button', { name: 'Сбросить фильтры', exact: true })
    .click()
  await expect(drawer).toBeVisible()
  expect(page.url()).toBe(original)
  await expect(
    drawer.getByRole('button', { name: 'Ванны', exact: true }),
  ).toHaveAttribute('aria-current', 'true')
  await drawer.getByRole('button', { name: 'Закрыть', exact: true }).click()
  await expect(drawer).toHaveCount(0)
  expect(page.url()).toBe(original)
  await expect(opener).toBeFocused()
})

test('draft metadata errors are retryable without changing the applied page', async ({
  page,
}) => {
  await page.goto('/catalog')
  let fail = true
  await page.route('**/api/v1/catalog/filter-options?**', (route) => {
    if (
      new URL(route.request().url()).searchParams.get('category') === 'bath' &&
      fail
    ) {
      fail = false
      return route.fulfill({ status: 503, json: {} })
    }
    return route.continue()
  })
  await page.getByRole('button', { name: 'Фильтры', exact: true }).click()
  const drawer = page.getByRole('dialog', { name: 'Фильтры каталога' })
  await drawer.getByRole('button', { name: 'Сантехника', exact: true }).click()
  await drawer.getByRole('button', { name: 'Ванны', exact: true }).click()
  await expect(drawer.getByRole('alert')).toContainText(
    'Не удалось загрузить фильтры',
  )
  await expect(
    drawer.getByRole('button', { name: 'Применить', exact: true }),
  ).toBeDisabled()
  expect(page.url()).not.toContain('category=')
  await drawer
    .getByRole('button', { name: 'Повторить загрузку', exact: true })
    .click()
  await expect(drawer.getByLabel('Акрил', { exact: true })).toBeVisible()
  await expect(
    drawer.getByRole('button', { name: 'Применить', exact: true }),
  ).toBeEnabled()
})

test('switching category cancels a held draft request and keeps the latest options', async ({
  page,
}) => {
  await page.goto('/catalog')
  const original = page.url()
  const bathOptions = '**/api/v1/catalog/filter-options?category=bath&**'
  let release: () => void = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(bathOptions, async (route) => {
    await held
    await route.continue()
  })

  await page.getByRole('button', { name: 'Фильтры', exact: true }).click()
  const drawer = page.getByRole('dialog', { name: 'Фильтры каталога' })
  const apply = drawer.getByRole('button', { name: 'Применить', exact: true })
  try {
    await drawer
      .getByRole('button', { name: 'Сантехника', exact: true })
      .click()
    await Promise.all([
      page.waitForRequest(bathOptions),
      drawer.getByRole('button', { name: 'Ванны', exact: true }).click(),
    ])
    await expect(apply).toBeDisabled()
    await expect(drawer.getByRole('status')).toContainText('Загружаем фильтры')

    await drawer.getByRole('button', { name: 'Материалы', exact: true }).click()
    const [cancelled] = await Promise.all([
      page.waitForEvent('requestfailed', {
        predicate: (request) =>
          new URL(request.url()).searchParams.get('category') === 'bath',
      }),
      drawer.getByRole('button', { name: 'Плитка', exact: true }).click(),
    ])
    expect(cancelled.failure()?.errorText).toBe('net::ERR_ABORTED')
    await expect(
      drawer.getByLabel('Серый', { exact: true }).first(),
    ).toBeVisible()
    await expect(apply).toBeEnabled()
  } finally {
    release()
  }
  await page.unrouteAll({ behavior: 'wait' })
  await expect(drawer.getByLabel('Акрил', { exact: true })).toHaveCount(0)
  await expect(drawer.getByRole('alert')).toHaveCount(0)
  await expect(page).toHaveURL(original)
  await expect(page.locator('.product-card')).toHaveCount(24)
})
