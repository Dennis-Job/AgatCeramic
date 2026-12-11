import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test.beforeEach(async ({ request }) => {
  await request.get('http://127.0.0.1:8015/__scenario?name=standalone-default')
})

test('stock filter reflects direct URLs and restores its state on Back', async ({
  page,
  request,
}) => {
  const allProductsUrl = '/catalog?category=tile&in_stock=0'
  const stockOnlyUrl = '/catalog?category=tile&in_stock=1'
  const chipLabel = 'Убрать фильтр: В наличии'
  for (const [url, stockOnly] of [
    [allProductsUrl, false],
    [stockOnlyUrl, true],
  ] as const) {
    const response = await request.get(url)
    expect(response.ok()).toBe(true)
    const html = await response.text()
    expect(html.includes(`aria-label="${chipLabel}"`)).toBe(stockOnly)
    expect(html.includes('Плитка 02')).toBe(!stockOnly)
  }

  await page.goto(allProductsUrl)
  const sidebar = page.getByRole('complementary', { name: 'Фильтры каталога' })
  const stock = sidebar.getByRole('switch', { name: 'В наличии', exact: true })
  const chip = page.getByRole('button', { name: chipLabel, exact: true })
  const unavailable = page.locator('.product-card').getByText('Нет в наличии', {
    exact: true,
  })

  await expect(stock).not.toBeChecked()
  await expect(chip).toHaveCount(0)
  await expect(unavailable.first()).toBeVisible()

  await stock.press('Space')
  await expect(page).toHaveURL(/in_stock=1/)
  await expect(stock).toBeChecked()
  await expect(chip).toBeVisible()
  await expect(page.locator('.product-card')).toHaveCount(14)
  await expect(unavailable).toHaveCount(0)

  await page.goBack()
  await expect(page).toHaveURL(allProductsUrl)
  await expect(stock).not.toBeChecked()
  await expect(chip).toHaveCount(0)
  await expect(unavailable.first()).toBeVisible()

  await page.goto(stockOnlyUrl)
  await expect(stock).toBeChecked()
  await expect(chip).toBeVisible()
  await expect(page.locator('.product-card')).toHaveCount(14)
  await expect(unavailable).toHaveCount(0)

  await chip.click()
  await expect(page).not.toHaveURL(/in_stock=/)
  await expect(stock).not.toBeChecked()
  await expect(chip).toHaveCount(0)
  await expect(unavailable.first()).toBeVisible()
})

test('light controls, stock switches and exact price slider stay synchronized', async ({
  page,
}) => {
  await page.goto('/catalog?category=tile')
  const sidebar = page.getByRole('complementary', { name: 'Фильтры каталога' })
  await expect(page.getByRole('combobox', { name: 'Сортировка' })).toHaveCSS(
    'background-color',
    'rgb(250, 250, 248)',
  )
  await expect(
    sidebar
      .getByRole('group', { name: 'Цвет', exact: true })
      .getByLabel('Серый', { exact: true }),
  ).toHaveCSS('background-color', 'rgb(250, 250, 248)')
  const colors = sidebar.getByRole('group', { name: 'Цвет', exact: true })
  await expect(colors.getByRole('checkbox', { name: 'Белый' })).toBeVisible()
  await expect(colors.getByRole('button')).toHaveCount(0)
  const stock = sidebar.getByRole('switch', { name: 'В наличии' })
  await stock.focus()
  await stock.press('Space')
  await expect(stock).toBeChecked()
  await expect(stock).toHaveCSS('background-color', 'rgb(20, 20, 20)')
  await expect(
    sidebar
      .locator('.ui-checkbox--switch')
      .first()
      .locator('.ui-checkbox__thumb'),
  ).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await expect(page).toHaveURL(/in_stock=1/)
  const lower = sidebar.getByRole('slider', { name: 'Минимальная цена' })
  const upper = sidebar.getByRole('slider', { name: 'Максимальная цена' })
  await expect(lower).toHaveAttribute('min', '10000')
  await expect(upper).toHaveAttribute('max', '35000')
  await lower.focus()
  await lower.press('ArrowRight')
  await expect(page).toHaveURL(/price_from=100.01/)
  await expect(sidebar.getByLabel('Цена от', { exact: true })).toHaveValue(
    '100,01',
  )
  await sidebar.getByLabel('Цена до', { exact: true }).fill('250,25')
  await expect(page).toHaveURL(/price_to=250.25/)
  await expect(upper).toHaveValue('25025')
  await expect(sidebar.locator('.ui-range__selection')).toHaveCSS(
    'background-color',
    'rgb(20, 20, 20)',
  )
  expect(
    await sidebar
      .locator('.ui-range__selection')
      .evaluate((el) => el.getBoundingClientRect().width),
  ).toBeLessThan(
    await sidebar
      .locator('.ui-range__track')
      .evaluate((el) => el.getBoundingClientRect().width),
  )
  await lower.press('End')
  await expect(page).toHaveURL(/price_from=250.25/)
  await expect(lower).toHaveValue('25025')
  await sidebar.getByRole('button', { name: 'Сбросить фильтры' }).click()
  await expect(page).not.toHaveURL(/price_from=|price_to=|in_stock=/)
  await expect(lower).toHaveValue('10000')
  await expect(upper).toHaveValue('35000')
  expect(
    (await new AxeBuilder({ page }).include('.catalog-sidebar').analyze())
      .violations,
  ).toEqual([])
})

test('mobile price slider and switches keep a draft until Apply and cancel on Escape', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/catalog?category=tile')
  await page.getByRole('button', { name: 'Фильтры', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Фильтры каталога' })
  const lower = dialog.getByRole('slider', { name: 'Минимальная цена' })
  await lower.press('ArrowRight')
  await dialog.getByRole('switch', { name: 'В наличии' }).check()
  await expect(page).not.toHaveURL(/price_from=|in_stock=/)
  await lower.press('Escape')
  await expect(dialog).toBeHidden()
  await page.getByRole('button', { name: 'Фильтры', exact: true }).click()
  await expect(lower).toHaveValue('10000')
  await lower.press('ArrowRight')
  await dialog.getByRole('button', { name: 'Применить', exact: true }).click()
  await expect(page).toHaveURL(/price_from=100.01/)
})

test('range handles support pointer dragging and absence of priced products', async ({
  page,
  request,
}) => {
  await page.goto('/catalog?category=tile')
  const lower = page.getByRole('slider', { name: 'Минимальная цена' })
  await lower.scrollIntoViewIfNeeded()
  const box = (await lower.boundingBox())!
  await page.mouse.move(box.x + 9, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 3, box.y + box.height / 2)
  await page.mouse.up()
  await expect(page).toHaveURL(/price_from=/)
  await lower.press('End')
  await expect(lower).toHaveValue('35000')
  const collapsed = (await lower.boundingBox())!
  await page.mouse.move(
    collapsed.x + collapsed.width - 9,
    collapsed.y + collapsed.height / 2,
  )
  await page.mouse.down()
  await page.mouse.move(
    collapsed.x + collapsed.width / 2,
    collapsed.y + collapsed.height / 2,
  )
  await page.mouse.up()
  await expect(lower).not.toHaveValue('35000')
  await expect(
    page.getByRole('slider', { name: 'Максимальная цена' }),
  ).toHaveValue('35000')
  await request.get('http://127.0.0.1:8015/__scenario?name=standalone-empty')
  await page.goto('/catalog')
  await expect(page.getByRole('slider')).toHaveCount(0)
  await expect(page.getByLabel('Цена от', { exact: true })).toBeVisible()
})

test('published option limit keeps selected values visible and can be expanded by keyboard', async ({
  page,
  request,
}, testInfo) => {
  await request.get(
    'http://127.0.0.1:8015/__scenario?name=standalone-filter-appearance',
  )
  const issues: string[] = []
  page.on('console', (message) => {
    if (/hydration/i.test(message.text())) issues.push(message.text())
  })
  const html = await (await request.get('/catalog?category=tile')).text()
  expect(html.includes('aria-label="Показать ещё — Длина · мм"')).toBe(true)
  await page.goto('/catalog?category=tile')
  const sidebar = page.getByRole('complementary', { name: 'Фильтры каталога' })
  const group = sidebar.getByRole('group', { name: 'Длина · мм', exact: true })
  const showMore = group.getByRole('button', { name: /^Показать ещё/ })
  const collapse = group.getByRole('button', { name: /^Свернуть/ })
  await expect(group.getByRole('checkbox')).toHaveCount(1)
  await expect(
    sidebar.getByRole('group', { name: 'Рисунок' }).getByRole('button'),
  ).toHaveCount(0)
  await expect(showMore).toHaveAttribute('aria-expanded', 'false')
  await showMore.press('Enter')
  await expect(group.getByRole('checkbox', { name: '600' })).toBeFocused()
  await expect(collapse).toHaveAttribute('aria-expanded', 'true')
  await expect(page).not.toHaveURL(/attributes=/)
  await group.getByRole('checkbox', { name: '800' }).check()
  await expect(page).toHaveURL(/attributes=.*800/)
  await collapse.click()
  await expect(group.getByRole('checkbox', { name: '800' })).toBeChecked()
  await expect(group.getByRole('checkbox', { name: '600' })).toHaveCount(0)
  await page.reload()
  await expect(group.getByRole('checkbox', { name: '800' })).toBeChecked()
  await expect(showMore).toBeVisible()

  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    const mobile = width < 1024
    if (mobile)
      await page.getByRole('button', { name: 'Фильтры', exact: true }).click()
    const region = mobile
      ? page.getByRole('dialog', { name: 'Фильтры каталога' })
      : sidebar
    const length = region.getByRole('group', { name: 'Длина · мм', exact: true })
    await length
      .getByRole('button', { name: /^Показать ещё/ })
      .scrollIntoViewIfNeeded()
    await expect(length.getByRole('checkbox', { name: '800' })).toBeChecked()
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true)
    await page.screenshot({
      path: testInfo.outputPath(`filter-options-${width}.png`),
    })
    if (mobile) await page.keyboard.press('Escape')
  }
  const axe = await new AxeBuilder({ page })
    .include('.catalog-sidebar')
    .analyze()
  expect(axe.violations).toEqual([])
  expect(issues).toEqual([])
})

test('mobile disclosure changes only visibility and respects Apply', async ({
  page,
  request,
}) => {
  await request.get(
    'http://127.0.0.1:8015/__scenario?name=standalone-filter-appearance',
  )
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/catalog?category=tile')
  await page.getByRole('button', { name: 'Фильтры', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Фильтры каталога' })
  const group = dialog.getByRole('group', { name: 'Длина · мм', exact: true })
  const showMore = group.getByRole('button', { name: /^Показать ещё/ })
  const length = group.getByRole('checkbox', { name: '800' })
  await showMore.click()
  await length.check()
  await group.getByRole('button', { name: /^Свернуть/ }).click()
  await expect(length).toBeChecked()
  await length.press('Space')
  await expect(length).toHaveCount(0)
  await expect(showMore).toBeFocused()
  await showMore.press('Enter')
  await length.check()
  await expect(page).not.toHaveURL(/attributes=/)
  await dialog.getByRole('button', { name: 'Применить', exact: true }).click()
  await expect(page).toHaveURL(/attributes=.*800/)
})
