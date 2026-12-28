import { expect, test } from '@playwright/test'

test.beforeEach(async ({ request }) => {
  await request.get('http://127.0.0.1:8015/__scenario?name=standalone-default')
})

test('mobile Apply round-trips legacy and choice attributes with readable chips', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 900 })
  const attributes = {
    1: { values: ['gray', 'white'] },
    2: { values: ['white'] },
    3: { values: ['false'] },
    4: { min: '0', max: '600' },
    5: { min: '0.5', max: '1.25' },
    6: { min: '2026-01-01', max: '2026-12-31' },
    7: { text: 'камень' },
    8: { text: 'матовая поверхность' },
  }
  const query = new URLSearchParams({
    category: 'tile',
    attributes: JSON.stringify(attributes),
    sort: 'price_desc',
  })
  const issues: string[] = []
  page.on('pageerror', (error) => issues.push(error.message))
  page.on('console', (message) => {
    if (/hydration/i.test(message.text())) issues.push(message.text())
  })
  const response = await page.goto(`/catalog?${query}`)
  expect(response?.status()).toBe(200)
  expect(await response!.text()).toContain('Морозостойкость: Нет')
  await page.getByRole('button', { name: 'Фильтры', exact: true }).click()
  const drawer = page.getByRole('dialog', { name: 'Фильтры каталога' })
  await expect(
    drawer
      .getByRole('group', { name: 'Цвет', exact: true })
      .getByLabel('Серый', { exact: true }),
  ).toBeChecked()
  await expect(
    drawer
      .getByRole('group', { name: 'Морозостойкость', exact: true })
      .getByRole('switch', { name: 'Нет', exact: true }),
  ).toBeChecked()
  await drawer.getByRole('button', { name: 'Применить', exact: true }).click()
  await expect(drawer).toHaveCount(0)
  const applied = new URL(page.url()).searchParams
  expect(JSON.parse(applied.get('attributes')!)).toEqual(attributes)
  expect(applied.get('sort')).toBe('price_desc')
  for (const label of [
    'Цвет: Серый, Белый',
    'Поверхность: Белый',
    'Морозостойкость: Нет',
    'Длина: от 0 до 600 мм',
    'Толщина: от 0.5 до 1.25 мм',
    'Дата выпуска: от 2026-01-01 до 2026-12-31',
    'Рисунок: камень',
    'Описание: матовая поверхность',
  ])
    await expect(
      page.getByRole('button', {
        name: 'Убрать фильтр: ' + label,
        exact: true,
      }),
    ).toBeVisible()
  expect(issues).toEqual([])
})

test('removing one and the last attribute retains explicit false stock and sort through history', async ({
  page,
}) => {
  const attributes = { 1: { values: ['gray'] }, 4: { min: '0' } }
  const query = new URLSearchParams({
    category: 'tile',
    attributes: JSON.stringify(attributes),
    in_stock: '0',
    sort: 'price_desc',
    page: '2',
  })
  await page.goto(`/catalog?${query}`)
  await page
    .getByRole('button', { name: 'Убрать фильтр: Цвет: Серый', exact: true })
    .click()
  await expect(page).not.toHaveURL(/[?&]page=/)
  const remaining = new URL(page.url()).searchParams
  expect(JSON.parse(remaining.get('attributes')!)).toEqual({ 4: { min: '0' } })
  expect(remaining.get('in_stock')).toBe('0')
  expect(remaining.get('sort')).toBe('price_desc')
  await page.goBack()
  await expect(page).toHaveURL(/[?&]page=2/)
  await expect(
    page.getByRole('button', {
      name: 'Убрать фильтр: Цвет: Серый',
      exact: true,
    }),
  ).toBeVisible()
  await page.goForward()
  await expect(page).not.toHaveURL(/[?&]page=/)
  await page
    .getByRole('button', { name: 'Убрать фильтр: Длина: от 0 мм', exact: true })
    .click()
  await expect(page).not.toHaveURL(/[?&]attributes=/)
  const cleared = new URL(page.url()).searchParams
  expect(cleared.get('in_stock')).toBe('0')
  expect(cleared.get('sort')).toBe('price_desc')
  await expect(page.locator('.product-card')).toHaveCount(24)
})

for (const raw of [
  '{broken',
  JSON.stringify({ 999: { values: [{ nested: 'gray' }] } }),
]) {
  test(`invalid original attributes reach server validation unchanged: ${raw}`, async ({
    page,
  }) => {
    const query = new URLSearchParams({ category: 'tile', attributes: raw })
    const response = await page.goto(`/catalog?${query}`)
    expect(response?.status()).toBe(422)
    await expect(page.getByRole('alert')).toContainText('Проверьте фильтры')
    expect(new URL(page.url()).searchParams.get('attributes')).toBe(raw)
    await page
      .getByRole('complementary', { name: 'Фильтры каталога' })
      .getByRole('button', { name: /^Сбросить (всё|фильтры)$/ })
      .click()
    await expect(page).not.toHaveURL(/[?&]attributes=/)
    await expect(page.locator('.product-card')).toHaveCount(24)
    const originalRequest = page.waitForRequest((request) => {
      const url = new URL(request.url())
      return (
        url.pathname === '/api/v1/catalog' &&
        url.searchParams.get('attributes') === raw
      )
    })
    await page.goBack()
    await originalRequest
    await expect(page.getByRole('alert')).toContainText('Проверьте фильтры')
    expect(new URL(page.url()).searchParams.get('attributes')).toBe(raw)
  })
}
