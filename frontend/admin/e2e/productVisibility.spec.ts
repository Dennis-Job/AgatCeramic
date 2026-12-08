import AxeBuilder from './approvedAccessibility'
import type { Page } from '@playwright/test'
import { mockCatalogApi, product } from './catalogApi'
import { createDeferredApiRequests } from './deferredApi'
import { expect, test } from './fixtures'

const productPath = `**/api/v1/admin/products/${product.id}`

async function openProduct(page: Page) {
  await page.goto('/products')
  await page
    .getByRole('button', { name: `Редактировать товар ${product.name}` })
    .click()
  return page.getByRole('dialog', { name: product.name })
}

for (const isActive of [true, false]) {
  const action = isActive ? 'Скрыть товар' : 'Опубликовать товар'

  test(`${action} preserves another editor's price and stock changes`, async ({
    page,
  }) => {
    await mockCatalogApi(page, { sourceProduct: { is_active: isActive } })
    let saved = { ...product, is_active: isActive }
    await page.route(productPath, async (route) => {
      if (route.request().method() !== 'PATCH') return route.fallback()
      saved = { ...saved, ...route.request().postDataJSON() }
      await route.fulfill({ json: { data: saved } })
    })

    const dialog = await openProduct(page)
    saved = { ...saved, price: '2490.00', stock_quantity: 27 }
    await dialog.getByRole('button', { name: 'Проверка' }).click()
    await expect(dialog.getByText('Информация о товаре')).toBeVisible()
    const response = page.waitForResponse(
      (result) =>
        new URL(result.url()).pathname.endsWith(`/products/${product.id}`) &&
        result.request().method() === 'PATCH',
    )
    await dialog.getByRole('button', { name: action }).click()
    expect((await response).request().postDataJSON()).toEqual({
      is_active: !isActive,
    })
    await expect(
      dialog.getByText(isActive ? 'Скрыт' : 'Опубликован', { exact: true }),
    ).toBeVisible()
    await expect(dialog.locator('#product-review-summary')).toContainText(
      /2\s490.*27 шт\./,
    )
  })

  test(`${action} waits for explicit save of changed product fields`, async ({
    page,
  }) => {
    await mockCatalogApi(page, { sourceProduct: { is_active: isActive } })
    const updates: Array<Partial<typeof product>> = []
    await page.route(productPath, (route) => {
      if (route.request().method() === 'PATCH')
        updates.push(route.request().postDataJSON())
      return route.fallback()
    })

    const dialog = await openProduct(page)
    const stock = dialog.getByRole('spinbutton', { name: 'Остаток' })
    await stock.fill('43')
    const review = dialog.getByRole('button', { name: 'Проверка' })
    const visibility = dialog.getByRole('button', { name: action })
    await review.click()
    await expect(visibility).toBeDisabled()
    await expect(
      dialog.getByRole('status').filter({ hasText: 'Основное и продажа' }),
    ).toBeVisible()
    expect(updates).toEqual([])

    await dialog.getByRole('button', { name: 'Основное и продажа' }).click()
    await expect(stock).toHaveValue('43')
    await dialog.getByRole('button', { name: 'Сохранить и продолжить' }).click()
    await expect(
      dialog.getByRole('status').filter({
        hasText: 'Основные и коммерческие данные сохранены.',
      }),
    ).toBeVisible()
    expect(updates).toHaveLength(1)
    expect(updates[0]).toMatchObject({ stock_quantity: 43 })

    await review.click()
    await expect(visibility).toBeEnabled()
    await visibility.click()
    await expect(
      dialog.getByText(isActive ? 'Скрыт' : 'Опубликован', { exact: true }),
    ).toBeVisible()
    expect(updates[1]).toEqual({ is_active: !isActive })
    await expect(dialog.locator('#product-review-summary')).toContainText(
      '43 шт.',
    )
  })
}

test('publication can be retried after rejection and locks step changes during the request', async ({
  page,
  browserIssueGuard,
}) => {
  const path = `/api/v1/admin/products/${product.id}`
  const deferred = createDeferredApiRequests()
  const pending = deferred.defer(path)
  browserIssueGuard.allowApiError(422, path)
  await mockCatalogApi(page, { sourceProduct: { is_active: false } })
  await page.route(
    productPath,
    async (route) => {
      await deferred.wait(path)
      await route.fulfill({
        status: 422,
        json: { error: { message: 'Заполните обязательные характеристики.' } },
      })
    },
    { times: 1 },
  )

  const dialog = await openProduct(page)
  const main = dialog.getByRole('button', { name: 'Основное и продажа' })
  const review = dialog.getByRole('button', { name: 'Проверка' })
  const publish = dialog.getByRole('button', { name: 'Опубликовать товар' })
  await review.click()
  await publish.focus()
  await page.keyboard.press('Enter')
  await pending.requested
  await expect(
    dialog.getByRole('button', { name: 'Публикация…' }),
  ).toBeDisabled()
  await expect(main).toBeDisabled()
  await expect(review).toBeFocused()
  pending.release()

  await expect(dialog.getByRole('alert')).toContainText(
    'Заполните обязательные характеристики.',
  )
  await expect(dialog.getByText('Скрыт', { exact: true })).toBeVisible()
  await expect(main).toBeEnabled()
  await expect(publish).toBeEnabled()
  await publish.click()
  await expect(dialog.getByText('Опубликован', { exact: true })).toBeVisible()
  await expect(dialog.getByRole('alert')).toHaveCount(0)
})

test('saving a draft edit preserves another editor’s price, stock and visibility', async ({
  page,
}) => {
  await mockCatalogApi(page, { sourceProduct: { is_active: false } })
  let saved = { ...product, is_active: false }
  const updates: Array<Partial<typeof product>> = []
  await page.route(productPath, async (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback()
    const update = route.request().postDataJSON()
    updates.push(update)
    saved = { ...saved, ...update }
    await route.fulfill({ json: { data: saved } })
  })

  const dialog = await openProduct(page)
  const description = 'Локальная правка описания'
  await dialog.getByLabel('Описание').fill(description)
  saved = { ...saved, price: '2490.00', stock_quantity: 27, is_active: true }
  await dialog.getByRole('button', { name: 'Сохранить и продолжить' }).click()
  await expect(
    dialog.getByRole('status').filter({
      hasText: 'Основные и коммерческие данные сохранены.',
    }),
  ).toBeVisible()
  expect(updates).toEqual([{ description }])

  await dialog.getByRole('button', { name: 'Проверка' }).click()
  await expect(dialog.getByText('Опубликован', { exact: true })).toBeVisible()
  await expect(dialog.locator('#product-review-summary')).toContainText(
    /2\s490.*27 шт\./,
  )
  await dialog.getByRole('button', { name: 'Скрыть товар' }).click()
  await expect(dialog.getByText('Скрыт', { exact: true })).toBeVisible()
  expect(updates).toEqual([{ description }, { is_active: false }])
})

test('the review explains the disabled action at supported widths and unlocks after reverting a field', async ({
  page,
}, testInfo) => {
  await mockCatalogApi(page, { sourceProduct: { is_active: false } })
  const dialog = await openProduct(page)
  const stock = dialog.getByRole('spinbutton', { name: 'Остаток' })
  const publish = dialog.getByRole('button', { name: 'Опубликовать товар' })
  const review = dialog.getByRole('button', { name: 'Проверка' })
  await stock.fill('43')
  await review.click()
  await expect(dialog.getByText('Информация о товаре')).toBeVisible()
  const footer = dialog.getByTestId('product-editor-footer')

  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(publish).toBeDisabled()
    await expect(footer.getByRole('status')).toContainText('Основное и продажа')
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true)
    expect(
      await footer.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true)
    await dialog.screenshot({
      path: testInfo.outputPath(`review-${width}.png`),
    })
  }
  expect(
    (
      await new AxeBuilder({ page })
        .include('[data-testid="product-editor-footer"]')
        .analyze()
    ).violations,
  ).toEqual([])

  await dialog.getByRole('button', { name: 'Основное и продажа' }).click()
  await stock.fill(String(product.stock_quantity))
  await review.click()
  await expect(publish).toBeEnabled()
  await expect(footer.getByRole('status')).not.toContainText(
    'Основное и продажа',
  )
})
