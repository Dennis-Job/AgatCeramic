import { expect, test } from '@playwright/test'

const mock = 'http://127.0.0.1:8015'
const tokenKey = 'agatceramic.cart.token'

test.beforeEach(async ({ request }) => {
  await request.get(mock + '/__scenario?name=default')
  await request.get(mock + '/__cart/reset')
})

test('opening an empty drawer leaves cart requests and storage untouched', async ({
  page,
  request,
}) => {
  const html = await (await request.get('/about')).text()
  expect(html).not.toContain('c'.repeat(64))
  await page.goto('/about')
  expect(
    (await (await request.get(mock + '/__cart/stats')).json()).requests,
  ).toHaveLength(0)
  const trigger = page.getByRole('button', { name: 'Корзина', exact: true })
  await expect(trigger).toBeEnabled()
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'Корзина', exact: true })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByText('Корзина пока пуста')).toBeVisible()
  const stats = await (await request.get(mock + '/__cart/stats')).json()
  expect(stats.requests).toEqual([])
  expect(
    await page.evaluate((key) => localStorage.getItem(key), tokenKey),
  ).toBeNull()
  expect(page.url()).not.toContain('c'.repeat(64))
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()
})

test('saved cart badge restores after reload before opening and cart edits/deletes through the API', async ({
  page,
  request,
}) => {
  const { token } = await (
    await request.post(mock + '/__cart/seed', {
      data: { items: [{ product_id: 1, quantity: 2 }] },
    })
  ).json()
  await page.addInitScript(
    ({ key, token }) => localStorage.setItem(key, token),
    { key: tokenKey, token },
  )
  await page.goto('/about')
  const trigger = page.getByRole('button', { name: 'Корзина', exact: true })
  const badge = trigger.locator('.cart-badge')
  const dialog = page.getByRole('dialog', { name: 'Корзина', exact: true })
  await expect(badge).toHaveText('1')
  await page.reload()
  await expect(badge).toHaveText('1')
  await expect(dialog).toHaveCount(0)
  const restored = await (await request.get(mock + '/__cart/stats')).json()
  expect(restored.requests.map((entry) => [entry.method, entry.token])).toEqual(
    [
      ['GET', token],
      ['GET', token],
    ],
  )
  await trigger.click()
  await expect(
    dialog.getByText('Тестовый керамогранит', { exact: true }),
  ).toBeVisible()
  await expect(
    dialog.getByText('2 469,00 ₽', { exact: true }).first(),
  ).toBeVisible()
  await dialog.getByRole('button', { name: /Увеличить количество/ }).click()
  await expect(
    dialog.getByText('3 703,50 ₽', { exact: true }).first(),
  ).toBeVisible()
  const stats = await (await request.get(mock + '/__cart/stats')).json()
  expect(
    stats.requests.some(
      (entry) =>
        entry.method === 'PATCH' &&
        entry.payload.quantity === 3 &&
        entry.token === token,
    ),
  ).toBe(true)
  await dialog.getByRole('button', { name: /Удалить/ }).click()
  await expect(dialog.getByText('Корзина пока пуста')).toBeVisible()
  await expect(badge).toHaveCount(0)
  const after = await (await request.get(mock + '/__cart/stats')).json()
  expect(
    after.requests.some(
      (entry) => entry.method === 'DELETE' && entry.token === token,
    ),
  ).toBe(true)
})

test('the cart opens against the right edge with a scrolling list and pinned total', async ({
  page,
  request,
}) => {
  const { token } = await (
    await request.post(mock + '/__cart/seed', {
      data: {
        items: Array.from({ length: 8 }, (_, index) => ({
          product_id: 1,
          quantity: index + 1,
        })),
      },
    })
  ).json()
  await page.addInitScript(
    ({ key, token }) => localStorage.setItem(key, token),
    { key: tokenKey, token },
  )
  await page.setViewportSize({ width: 1024, height: 440 })
  await page.goto('/about')
  const trigger = page.getByRole('button', { name: 'Корзина', exact: true })
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'Корзина', exact: true })
  await expect(dialog.getByRole('heading', { level: 2 })).toHaveText(
    'Корзина (8)',
  )
  expect(await dialog.boundingBox()).toEqual({
    x: 564,
    y: 0,
    width: 460,
    height: 440,
  })
  const footer = dialog.getByRole('button', { name: 'Оформить заказ' })
  await expect(footer).toBeInViewport()
  const lastItem = dialog.getByRole('article').last()
  await expect(lastItem).not.toBeInViewport()
  await lastItem.scrollIntoViewIfNeeded()
  await expect(lastItem).toBeInViewport()
  await expect(footer).toBeInViewport()
  await expect(dialog.getByRole('heading', { level: 2 })).toBeInViewport()
  await page.mouse.click(100, 200)
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()
})

for (const [mode, staleToken] of [
  ['expired', 'c'.repeat(64)],
  ['unknown', 'd'.repeat(64)],
  ['malformed', 'invalid-token'],
] as const) {
  test(`opening an empty drawer discards the ${mode} token without creating a cart`, async ({
    page,
    request,
  }) => {
    await request.get(mock + '/__cart/reset?mode=' + mode)
    await page.addInitScript(
      ({ key, token }) => localStorage.setItem(key, token),
      { key: tokenKey, token: staleToken },
    )
    await page.goto('/about')
    await expect
      .poll(() => page.evaluate((key) => localStorage.getItem(key), tokenKey))
      .toBeNull()
    await page.getByRole('button', { name: 'Корзина', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Корзина', exact: true })
    await expect(dialog.getByText('Корзина пока пуста')).toBeVisible()
    const stats = await (await request.get(mock + '/__cart/stats')).json()
    expect(stats.requests.map((entry) => [entry.method, entry.token])).toEqual(
      mode === 'malformed' ? [] : [['GET', staleToken]],
    )
  })
}

test('transient cart read failures retain the saved token and allow retry', async ({
  page,
  request,
}) => {
  await request.get(mock + '/__cart/reset?mode=error')
  const { token } = await (
    await request.post(mock + '/__cart/seed', { data: { items: [] } })
  ).json()
  await page.addInitScript(
    ({ key, token }) => localStorage.setItem(key, token),
    { key: tokenKey, token },
  )
  await page.goto('/about')
  await expect
    .poll(
      async () =>
        (await (await request.get(mock + '/__cart/stats')).json()).requests
          .length,
    )
    .toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Корзина', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Корзина', exact: true })
  await expect(dialog.getByRole('alert')).toContainText('Не удалось')
  expect(
    await page.evaluate((key) => localStorage.getItem(key), tokenKey),
  ).toBe(token)
  await expect(dialog.getByRole('button', { name: 'Повторить' })).toBeEnabled()
  await request.get(mock + '/__cart/reset')
  await request.post(mock + '/__cart/seed', { data: { items: [] } })
  await dialog.getByRole('button', { name: 'Повторить' }).click()
  await expect(dialog.getByText('Корзина пока пуста')).toBeVisible()
  const stats = await (await request.get(mock + '/__cart/stats')).json()
  expect(stats.requests.map((entry) => [entry.method, entry.token])).toEqual([
    ['GET', token],
  ])
})

test('a rejected first item leaves the newly created cart available for the next add', async ({
  page,
  request,
}) => {
  await page.goto('/products/product-1')
  const quantity = page.getByRole('spinbutton', {
    name: 'Количество, м²',
    exact: true,
  })
  const add = page.getByRole('button', { name: 'В корзину', exact: true })
  await quantity.fill('11')
  await quantity.press('Tab')
  await add.click()
  await expect(page.getByRole('alert')).toContainText('Товар недоступен')
  const token = await page.evaluate(
    (key) => localStorage.getItem(key),
    tokenKey,
  )
  expect(token).toMatch(/^[a-f0-9]{64}$/)
  const rejected = await (await request.get(mock + '/__cart/stats')).json()
  expect(rejected.items).toEqual([])
  expect(rejected.requests).toMatchObject([
    { method: 'POST', pathname: '/api/v1/cart', token: null, payload: null },
    {
      method: 'POST',
      pathname: '/api/v1/cart/items',
      token,
      payload: { product_id: 1, quantity: 11 },
    },
  ])
  await quantity.fill('1')
  await quantity.press('Tab')
  await add.click()
  await expect(
    page.getByRole('status').filter({ hasText: 'Товар добавлен в корзину.' }),
  ).toBeVisible()
  const added = await (await request.get(mock + '/__cart/stats')).json()
  expect(added.items).toMatchObject([{ product_id: 1, quantity: 1 }])
  expect(added.requests).toMatchObject([
    ...rejected.requests,
    {
      method: 'POST',
      pathname: '/api/v1/cart/items',
      token,
      payload: { product_id: 1, quantity: 1 },
    },
  ])
})

test('cart rejects fractional quantities, restores server values after rejection and never retries failed writes', async ({
  page,
  request,
}) => {
  const { token } = await (
    await request.post(mock + '/__cart/seed', {
      data: { items: [{ product_id: 1, quantity: 2 }] },
    })
  ).json()
  await page.addInitScript(
    ({ key, token }) => localStorage.setItem(key, token),
    { key: tokenKey, token },
  )
  await page.goto('/about')
  await page.getByRole('button', { name: 'Корзина', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Корзина', exact: true })
  const quantity = dialog.getByRole('spinbutton')
  await expect(quantity).toHaveValue('2')
  await quantity.fill('2.5')
  await quantity.press('Enter')
  await quantity.blur()
  const fractional = await (await request.get(mock + '/__cart/stats')).json()
  expect(fractional.requests.filter((entry) => entry.method !== 'GET')).toEqual(
    [],
  )
  await expect(quantity).toHaveValue('2')
  await expect(dialog.getByRole('alert')).toContainText(
    'Укажите целое количество',
  )

  await quantity.fill('11')
  await quantity.press('Enter')
  await expect(dialog.getByRole('alert')).toHaveText(
    'В наличии 10 м² товара «Тестовый керамогранит».',
  )
  await expect(dialog.getByRole('button', { name: 'Повторить' })).toHaveCount(0)
  await expect(quantity).toHaveValue('2')
  const rejected = await (await request.get(mock + '/__cart/stats')).json()
  expect(rejected.items[0].quantity).toBe(2)

  let attemptedWrites = 0
  await page.route('**/api/v1/cart/items/*', async (route) => {
    if (route.request().method() === 'PATCH') {
      attemptedWrites++
      await route.abort('connectionfailed')
    } else await route.continue()
  })
  await dialog.getByRole('button', { name: /Увеличить количество/ }).click()
  await expect(dialog.getByRole('alert')).toContainText('Не удалось')
  await expect(quantity).toHaveValue('2')
  expect(attemptedWrites).toBe(1)
  await dialog.getByRole('button', { name: 'Повторить' }).click()
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await expect(quantity).toHaveValue('2')
  expect(attemptedWrites).toBe(1)
})
