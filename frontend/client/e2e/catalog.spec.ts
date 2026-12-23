import { selectChoice } from './helpers/selectChoice'
import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test.beforeEach(async ({ request }) => {
  await request.get('http://127.0.0.1:8015/__scenario?name=standalone-default')
})

test('compact checkboxes retain keyboard, forced colors and touch behavior', async ({
  page,
  browser,
}, testInfo) => {
  await page.goto('/catalog?category=tile')
  const form = page.getByRole('complementary', { name: 'Фильтры каталога' })
  const checkbox = form
    .getByRole('group', { name: 'Цвет', exact: true })
    .getByLabel('Серый', { exact: true })
  await checkbox.focus()
  await checkbox.press('Space')
  await expect(checkbox).toBeChecked()
  await expect(checkbox).toHaveCSS('background-color', 'rgb(20, 20, 20)')
  await expect(checkbox).toHaveCSS('border-color', 'rgb(20, 20, 20)')
  await expect(checkbox.locator('..').locator('.ui-checkbox__mark')).toHaveCSS(
    'color',
    'rgb(255, 255, 255)',
  )
  await expect(checkbox).toHaveCSS('outline-style', 'solid')
  await expect(checkbox.locator('..').locator('.ui-checkbox__mark')).toHaveCSS(
    'visibility',
    'visible',
  )
  await checkbox.blur()
  await checkbox
    .locator('..')
    .screenshot({ path: testInfo.outputPath('checkbox-checked.png') })
  await checkbox.press('Space')
  await expect(checkbox).not.toBeChecked()
  await expect(checkbox).toHaveCSS('border-color', 'rgb(205, 201, 192)')
  await checkbox.blur()
  await checkbox
    .locator('..')
    .screenshot({ path: testInfo.outputPath('checkbox-unchecked.png') })
  await page.emulateMedia({ forcedColors: 'active' })
  await expect(checkbox).toHaveCSS('appearance', 'auto')
  await page.emulateMedia({ forcedColors: 'none' })

  const touch = await browser.newContext({
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  })
  const mobile = await touch.newPage()
  await mobile.goto('/catalog?category=tile')
  await mobile.getByRole('button', { name: 'Фильтры', exact: true }).click()
  const dialog = mobile.getByRole('dialog', { name: 'Фильтры каталога' })
  const stock = dialog.getByLabel('В наличии', { exact: true })
  expect(
    (await stock.locator('..').boundingBox())!.height,
  ).toBeGreaterThanOrEqual(44)
  expect(
    (await dialog.getByLabel('Цена от').boundingBox())!.height,
  ).toBeGreaterThanOrEqual(44)
  await stock.check()
  await expect(stock).toBeChecked()
  await dialog.getByRole('button', { name: 'Применить', exact: true }).click()
  await expect(mobile).toHaveURL(/in_stock=1/)
  expect(
    (await mobile
      .getByRole('button', { name: 'Убрать фильтр: В наличии', exact: true })
      .boundingBox())!.height,
  ).toBeGreaterThanOrEqual(44)
  await touch.close()
})

test('standalone SSR catalog survives missing and failed CMS, and absent catalog blocks', async ({
  request,
}) => {
  for (const scenario of [
    'standalone-default',
    'standalone-missing',
    'standalone-cms-error',
  ]) {
    await request.get('http://127.0.0.1:8015/__scenario?name=' + scenario)
    const response = await request.get('/catalog')
    expect(response.status()).toBe(200)
    const html = await response.text()
    expect(html).toContain('Плитка 01')
    expect(html).toContain('Фильтры каталога')
    expect(html).toContain('CollectionPage')
  }
})

const ssrListingErrors = [
  {
    cause: 'a sort rejected by the catalog API',
    path: '/catalog?sort=bad&price_from=1',
    scenario: 'standalone-default',
    status: 422,
    message: 'Проверьте фильтры',
  },
  {
    cause: 'a repeated filter rejected by the storefront',
    path: '/catalog?brand=atlas&brand=empty',
    scenario: 'standalone-error',
    status: 422,
    message: 'Проверьте фильтры',
  },
  {
    cause: 'an attribute rejected by the catalog API',
    path: `/catalog?category=tile&attributes=${encodeURIComponent(JSON.stringify({ 999: { values: ['gray'] } }))}`,
    scenario: 'standalone-default',
    status: 422,
    message: 'Проверьте фильтры',
  },
  {
    cause: 'an unavailable catalog API',
    path: '/catalog',
    scenario: 'standalone-error',
    status: 503,
    message: 'Не удалось загрузить каталог',
  },
  {
    cause: 'an unavailable catalog API with an invalid sort',
    path: '/catalog?sort=bad&price_from=1',
    scenario: 'standalone-error',
    status: 503,
    message: 'Не удалось загрузить каталог',
  },
] as const

test('reset recovers from an invalid sort without hiding the original error', async ({
  page,
}) => {
  await page.goto('/catalog?sort=bad&price_from=1')
  await expect(page.getByRole('alert')).toContainText('Проверьте фильтры')
  await page
    .getByRole('complementary', { name: 'Фильтры каталога' })
    .getByRole('button', { name: 'Сбросить всё', exact: true })
    .click()
  await expect(page).toHaveURL(/\/catalog#catalog-products$/)
  await expect(page.locator('.product-card')).toHaveCount(24)
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('whole catalog recovery links carry only an allowed sort', async ({
  page,
  request,
}) => {
  for (const path of [
    '/category/tile',
    '/brand/atlas',
    '/collection/atlas/stone',
  ]) {
    await request.get(
      'http://127.0.0.1:8015/__scenario?name=standalone-collection-scope',
    )
    for (const sort of ['bad', 'price_desc']) {
      const query = new URLSearchParams({
        sort,
        price_from: '1',
        attributes: JSON.stringify({ 999: { values: ['gray'] } }),
      })
      await page.goto(`${path}?${query}`)
      await expect(page.getByRole('alert')).toContainText('Проверьте фильтры')
      const link = page.getByRole('link', { name: 'Весь каталог', exact: true })
      const target = `/catalog${sort === 'bad' ? '' : '?sort=' + sort}#catalog-products`
      await expect(link).toHaveAttribute('href', target)
      await link.click()
      await expect(page).toHaveURL('http://127.0.0.1:3015' + target)
      await expect(page.locator('.product-card').first()).toBeVisible()
      await expect(page.getByRole('alert')).toHaveCount(0)
    }
  }
})

const recoveryScopes: {
  path: string
  scenario: string
  context: Record<string, string>
}[] = [
  { path: '/catalog', scenario: 'standalone-default', context: {} },
  {
    path: '/catalog',
    scenario: 'standalone-default',
    context: { category: 'tile', brand: 'atlas' },
  },
  {
    path: '/category/tile',
    scenario: 'standalone-category-pages',
    context: {},
  },
  {
    path: '/brand/atlas',
    scenario: 'standalone-brand-scope',
    context: { category: 'tile' },
  },
  {
    path: '/collection/atlas/stone',
    scenario: 'standalone-collection-scope',
    context: { category: 'tile' },
  },
]

for (const width of [640, 1280]) {
  for (const { path, scenario, context } of recoveryScopes) {
    test(`invalid sort recovery preserves ${path} ${JSON.stringify(context)} scope at ${width}px`, async ({
      page,
      request,
    }) => {
      await request.get(`http://127.0.0.1:8015/__scenario?name=${scenario}`)
      await page.setViewportSize({ width, height: 900 })
      for (const sort of ['sort=bad', 'sort=bad&sort=price_desc', 'sort']) {
        const query = new URLSearchParams(context)
        query.set('price_from', '1')
        query.set('page', '2')
        const original = `${path}?${query}&${sort}`
        const response = await page.goto(original)
        expect(response?.status()).toBe(422)
        await expect(page.getByRole('alert')).toContainText('Проверьте фильтры')
        await expect(page).toHaveURL(new RegExp(sort + '$'))
        if (width < 1024)
          await page
            .getByRole('button', { name: 'Фильтры', exact: true })
            .click()
        const form = page.getByRole(width < 1024 ? 'dialog' : 'complementary', {
          name: 'Фильтры каталога',
        })
        await form
          .getByRole('button', { name: /^Сбросить (всё|фильтры)$/ })
          .click()
        if (width < 1024) {
          await expect(page).toHaveURL(new RegExp(sort + '$'))
          await form
            .getByRole('button', { name: 'Применить', exact: true })
            .click()
          await expect(form).toHaveCount(0)
        }
        await expect(page).toHaveURL(
          (url) =>
            url.pathname === path &&
            url.search ===
              (Object.keys(context).length
                ? '?' + new URLSearchParams(context)
                : '') &&
            url.hash === '#catalog-products',
        )
        await expect(page.locator('.product-card').first()).toBeVisible()
        await expect(page.getByRole('alert')).toHaveCount(0)
        expect((await request.get(page.url())).status()).toBe(200)
        await page.goBack()
        await expect(page).toHaveURL(new RegExp(sort + '$'))
        await expect(page.getByRole('alert')).toContainText('Проверьте фильтры')
        await page.goForward()
        await expect(page.locator('.product-card').first()).toBeVisible()
      }
    })
  }

  test(`reset retains every allowed sort and selected context at ${width}px`, async ({
    page,
    request,
  }) => {
    for (const { path, scenario, context } of recoveryScopes) {
      await request.get(`http://127.0.0.1:8015/__scenario?name=${scenario}`)
      await page.setViewportSize({ width, height: 900 })
      for (const sort of [
        'name_asc',
        'name_desc',
        'price_asc',
        'price_desc',
        'newest',
      ]) {
        const query = new URLSearchParams(context)
        query.set('sort', sort)
        query.set('price_from', '1')
        query.set('attributes', JSON.stringify({ 999: { values: ['gray'] } }))
        expect((await page.goto(`${path}?${query}`))?.status()).toBe(422)
        await expect(page.getByRole('alert')).toContainText('Проверьте фильтры')
        if (width < 1024)
          await page
            .getByRole('button', { name: 'Фильтры', exact: true })
            .click()
        const form = page.getByRole(width < 1024 ? 'dialog' : 'complementary', {
          name: 'Фильтры каталога',
        })
        await form
          .getByRole('button', { name: /^Сбросить (всё|фильтры)$/ })
          .click()
        if (width < 1024)
          await form
            .getByRole('button', { name: 'Применить', exact: true })
            .click()
        query.delete('price_from')
        query.delete('attributes')
        await expect(page).toHaveURL(
          (url) =>
            url.pathname === path &&
            url.searchParams.size === query.size &&
            [...query].every(
              ([key, value]) => url.searchParams.get(key) === value,
            ) &&
            url.hash === '#catalog-products',
        )
        await expect(page.locator('.product-card').first()).toBeVisible()
        await expect(page.getByRole('alert')).toHaveCount(0)
      }
    }
  })
}

test('invalid sort recovery is accessible at all required widths', async ({
  page,
}, testInfo) => {
  const issues: string[] = []
  page.on('pageerror', (error) => issues.push(error.message))
  page.on('console', (message) => {
    if (/hydration/i.test(message.text())) issues.push(message.text())
  })
  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/catalog?sort=bad&price_from=1')
    await expect(page.getByRole('alert')).toContainText('Проверьте фильтры')
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await page.screenshot({
      path: testInfo.outputPath(`sort-error-${width}.png`),
      fullPage: true,
    })
    if (width < 1024) {
      const opener = page.getByRole('button', { name: 'Фильтры', exact: true })
      await opener.focus()
      await opener.press('Enter')
      await expect(page.getByRole('dialog')).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(
        page.getByRole('button', { name: 'Закрыть', exact: true }),
      ).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(opener).toBeFocused()
      await opener.press('Enter')
      await expect(page.getByRole('dialog')).toBeFocused()
      await page.screenshot({
        path: testInfo.outputPath(`sort-drawer-${width}.png`),
        fullPage: true,
      })
    }
    const form = page.getByRole(width < 1024 ? 'dialog' : 'complementary', {
      name: 'Фильтры каталога',
    })
    const reset = form.getByRole('button', {
      name: 'Сбросить всё',
      exact: true,
    })
    await reset.focus()
    expect(
      await reset.evaluate((el) => getComputedStyle(el).outlineStyle),
    ).not.toBe('none')
    await reset.press('Enter')
    await expect(form.getByLabel('Цена от')).toHaveValue('')
    if (width < 1024) {
      const apply = form.getByRole('button', { name: 'Применить', exact: true })
      await expect(apply).toBeEnabled()
      await apply.press('Enter')
    }
    await expect(page.locator('.product-card')).toHaveCount(24)
    await expect(page.getByRole('alert')).toHaveCount(0)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
    await page.screenshot({
      path: testInfo.outputPath(`sort-recovered-${width}.png`),
      fullPage: true,
    })
  }
  expect(issues).toEqual([])
})

for (const { cause, path, scenario, status, message } of ssrListingErrors) {
  test(`SSR returns ${status} for ${cause}`, async ({ request }) => {
    await request.get(`http://127.0.0.1:8015/__scenario?name=${scenario}`)
    const response = await request.get(path)
    const html = await response.text()
    const [head, body] = html.split('</head>')

    expect(response.status()).toBe(status)
    expect(body).toContain(message)
    expect(head).toContain('<meta name="robots" content="noindex,follow">')
    expect(head).not.toContain('rel="canonical"')
  })
}

test('automatic filters commit to URL, scoped characteristics reset and history restores', async ({
  page,
}) => {
  await page.goto('/catalog?category=tile')
  const filters = page.getByRole('complementary', { name: 'Фильтры каталога' })
  await expect(
    filters.getByText('Морозостойкость', { exact: true }),
  ).toBeVisible()
  await filters.getByLabel('Цена от').fill('120')
  await filters.getByLabel('Нет', { exact: true }).check()
  await expect(page).toHaveURL(/price_from=120/)
  await expect(page).toHaveURL(/attributes=/)
  await expect(page.locator('.product-card')).toHaveCount(1)
  await page
    .getByRole('navigation', { name: 'Категории каталога' })
    .getByRole('link', { name: 'Мозаика', exact: true })
    .click()
  await expect(page).toHaveURL(/category=mosaic/)
  expect(page.url()).not.toContain('attributes')
  await expect(
    filters.getByText('Морозостойкость', { exact: true }),
  ).toHaveCount(0)
  await page.goBack()
  await expect(filters.getByLabel('Цена от')).toHaveValue('120,00')
  await expect(filters.getByLabel('Нет', { exact: true })).toBeChecked()
})

test('pagination, sorting, empty, validation error and retry are usable', async ({
  page,
  request,
}) => {
  await page.goto('/catalog')
  await expect(page.locator('.product-card')).toHaveCount(24)
  await page.getByRole('link', { name: 'Показать ещё 3' }).click()
  await expect(page.locator('.product-card')).toHaveCount(27)
  await selectChoice(
    page.getByRole('combobox', { name: 'Сортировка', exact: true }),
    'Цена по убыванию',
  )
  await expect(page).not.toHaveURL(/page=2/)
  await page.goto('/catalog?category=mosaic')
  await expect(
    page.getByText('По вашему запросу ничего не найдено'),
  ).toBeVisible()
  await page.goto(
    '/catalog?attributes=%7B%221%22%3A%7B%22values%22%3A%5B%22gray%22%5D%7D%7D',
  )
  await expect(page.getByRole('alert')).toContainText('Проверьте фильтры')
  await request.get('http://127.0.0.1:8015/__scenario?name=standalone-error')
  await page.goto('/catalog')
  await expect(page.getByRole('alert')).toContainText(
    'Не удалось загрузить каталог',
  )
  await request.get('http://127.0.0.1:8015/__scenario?name=standalone-default')
  await page.getByRole('button', { name: 'Повторить загрузку' }).click()
  await expect(page.locator('.product-card')).toHaveCount(24)
})

test('responsive filters, drawer focus and keyboard, motion, axe and hydration', async ({
  page,
}, testInfo) => {
  const issues: string[] = []
  page.on('pageerror', (error) => issues.push(error.message))
  page.on('console', (message) => {
    if (/hydration/i.test(message.text())) issues.push(message.text())
  })
  await page.goto('/catalog?category=tile')
  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
    if (width < 1024) {
      const opener = page.getByRole('button', { name: 'Фильтры', exact: true })
      await opener.click()
      const dialog = page.getByRole('dialog', { name: 'Фильтры каталога' })
      await expect(dialog).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(
        dialog.getByRole('button', { name: 'Закрыть' }),
      ).toBeFocused()
      await page.screenshot({
        path: testInfo.outputPath('catalog-drawer-' + width + '.png'),
        fullPage: true,
      })
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
      await expect(opener).toBeFocused()
    }
    if (width >= 1024) {
      const date = page
        .getByRole('complementary')
        .getByRole('group', { name: 'Дата выпуска', exact: true })
        .getByLabel('2026-01-01', { exact: true })
        .locator('..')
      expect(
        await date.evaluate((el) => el.clientWidth >= el.scrollWidth),
      ).toBe(true)
      await date.scrollIntoViewIfNeeded()
      await page.screenshot({
        path: testInfo.outputPath('catalog-date-' + width + '.png'),
      })
    }
    await page.screenshot({
      path: testInfo.outputPath('catalog-' + width + '.png'),
      fullPage: true,
    })
  }
  const violations = (await new AxeBuilder({ page }).analyze()).violations
  // Keep the existing approved ProductCard placeholder contrast finding explicit.
  const known = violations.filter(
    (violation) =>
      violation.id === 'color-contrast' &&
      violation.nodes.every((node) =>
        node.target.every(
          (target) =>
            typeof target === 'string' && target.endsWith('.image-empty'),
        ),
      ),
  )
  expect(known.length).toBeLessThanOrEqual(1)
  expect(violations.filter((violation) => !known.includes(violation))).toEqual(
    [],
  )
  expect(issues).toEqual([])
})

test('price fields format editable rubles while URL carries exact decimals', async ({
  page,
}) => {
  await page.goto('/catalog')
  const field = page.getByRole('complementary').getByLabel('Цена от')
  await field.fill('17926.5')
  await field.blur()
  await expect(field).toHaveValue('17\u00a0926,50')
  await expect(page).toHaveURL(/price_from=17926.50/)
})

test('malformed nested and repeated query values show a recoverable error', async ({
  page,
}) => {
  const issues: string[] = []
  page.on('pageerror', (error) => issues.push(error.message))
  for (const query of [
    'category=tile&attributes=' +
      encodeURIComponent(
        JSON.stringify({ 17: { min: 1 }, 2: { values: 'wrong' } }),
      ),
    'brand=atlas&brand=empty',
    'price_from=10&price_from=20',
  ]) {
    await page.goto('/catalog?' + query)
    await expect(page.getByRole('alert')).toContainText('Проверьте фильтры')
    await page
      .getByRole('button', { name: /^Сбросить (всё|фильтры)$/ })
      .first()
      .click()
    await expect(page.locator('.product-card')).toHaveCount(24)
  }
  expect(issues).toEqual([])
})

test('mobile draft brand changes clear incompatible collections and restore applied choices', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 900 })
  await page.goto('/catalog?category=tile')
  const original = page.url()
  await page.getByRole('button', { name: 'Фильтры', exact: true }).click()
  const form = page.getByRole('dialog', { name: 'Фильтры каталога' })
  await selectChoice(
    form.getByRole('combobox', { name: 'Бренд', exact: true }),
    'Atlas',
  )
  await selectChoice(
    form.getByRole('combobox', { name: 'Коллекция', exact: true }),
    'Stone',
  )
  await selectChoice(
    form.getByRole('combobox', { name: 'Бренд', exact: true }),
    'Другой бренд',
  )
  await expect(
    form.getByRole('combobox', { name: 'Коллекция', exact: true }),
  ).toHaveText('Все коллекции')
  await selectChoice(
    form.getByRole('combobox', { name: 'Бренд', exact: true }),
    'Atlas',
  )
  await form.getByRole('combobox', { name: 'Коллекция', exact: true }).click()
  await expect(
    form.getByRole('option', { name: 'Stone', exact: true }),
  ).toHaveCount(1)
  await form
    .getByRole('combobox', { name: 'Коллекция', exact: true })
    .press('Escape')
  await selectChoice(
    form.getByRole('combobox', { name: 'Коллекция', exact: true }),
    'Stone',
  )
  await selectChoice(
    form.getByRole('combobox', { name: 'Бренд', exact: true }),
    'Все бренды',
  )
  await expect(
    form.getByRole('combobox', { name: 'Коллекция', exact: true }),
  ).toHaveText('Сначала выберите бренд')
  await expect(
    form.getByRole('combobox', { name: 'Коллекция', exact: true }),
  ).toBeDisabled()
  expect(page.url()).toBe(original)
  await form.getByRole('button', { name: 'Применить', exact: true }).click()
  await expect(page).not.toHaveURL(/collection=/)
  await expect(page).not.toHaveURL(/brand=/)
})

test('reset retains sorting; applied chips describe selected values and bounds', async ({
  page,
}) => {
  const attributes = {
    1: { values: ['gray'] },
    3: { values: ['false'] },
    4: { min: '0', max: '600' },
  }
  await page.goto(
    '/catalog?category=tile&sort=price_desc&attributes=' +
      encodeURIComponent(JSON.stringify(attributes)),
  )
  await expect(
    page.getByRole('button', {
      name: 'Убрать фильтр: Цвет: Серый',
      exact: true,
    }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', {
      name: 'Убрать фильтр: Морозостойкость: Нет',
      exact: true,
    }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', {
      name: 'Убрать фильтр: Длина: от 0 до 600 мм',
      exact: true,
    }),
  ).toBeVisible()
  await page
    .getByRole('button', { name: 'Сбросить фильтры', exact: true })
    .last()
    .click()
  await expect(page).toHaveURL(/category=tile/)
  await expect(page).not.toHaveURL(/attributes=/)
  await page.getByRole('link', { name: 'Весь каталог', exact: true }).click()
  await expect(page).toHaveURL(/\/catalog\?sort=price_desc#catalog-products$/)
  expect(page.url()).not.toContain('category=')
})

test('pending category result disables stale characteristic controls', async ({
  page,
}) => {
  await page.goto('/catalog?category=tile')
  let release: () => void = () => {}
  const wait = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/catalog?**', async (route) => {
    await wait
    await route.continue()
  })
  await page
    .getByRole('navigation', { name: 'Категории каталога' })
    .getByRole('link', { name: 'Мозаика', exact: true })
    .click()
  const stale = page
    .getByRole('complementary')
    .getByRole('group', { name: 'Рисунок', exact: true })
    .getByRole('checkbox')
    .first()
  await expect
    .poll(async () => !(await stale.isVisible()) || !(await stale.isEnabled()))
    .toBe(true)
  release()
  await expect(
    page
      .getByRole('complementary')
      .getByRole('group', { name: 'Рисунок', exact: true }),
  ).toHaveCount(0)
})

test('reset clears draft and money validity even when URL and hash are unchanged', async ({
  page,
}) => {
  await page.goto('/catalog#catalog-products')
  const form = page.getByRole('complementary')
  await form.getByRole('button', { name: 'Сбросить всё', exact: true }).click()
  await form.getByLabel('Цена от').fill('wrong')
  await form.getByLabel('Цена от').blur()
  expect(
    await form
      .getByLabel('Цена от')
      .evaluate((el: HTMLInputElement) => el.validity.valid),
  ).toBe(false)
  await selectChoice(
    form.getByRole('combobox', { name: 'Бренд', exact: true }),
    'Atlas',
  )
  await form.getByRole('button', { name: 'Сбросить всё', exact: true }).click()
  await expect(form.getByLabel('Цена от')).toHaveValue('')
  await expect(
    form.getByRole('combobox', { name: 'Бренд', exact: true }),
  ).toHaveText('Все бренды')
  expect(
    await form
      .getByLabel('Цена от')
      .evaluate((el: HTMLInputElement) => el.validity.valid),
  ).toBe(true)
  await form.getByLabel('Цена от').fill('120')
  await expect(page).toHaveURL(/price_from=120(?:\.00)?(?:#|&|$)/)
})

test('all characteristic input types serialize exact selected values including zero and false', async ({
  page,
}) => {
  await page.goto('/catalog?category=tile')
  const form = page.getByRole('complementary')
  await form
    .getByRole('group', { name: 'Цвет', exact: true })
    .getByLabel('Серый')
    .check()
  await expect
    .poll(() =>
      JSON.parse(new URL(page.url()).searchParams.get('attributes') || '{}'),
    )
    .toEqual({ 1: { values: ['gray'] } })
  await form
    .getByRole('group', { name: 'Поверхность', exact: true })
    .getByLabel('Белый')
    .check()
  await expect
    .poll(() =>
      JSON.parse(new URL(page.url()).searchParams.get('attributes') || '{}'),
    )
    .toEqual({ 1: { values: ['gray'] }, 2: { values: ['white'] } })
  await form
    .getByRole('group', { name: 'Морозостойкость', exact: true })
    .getByRole('switch', { name: 'Нет', exact: true })
    .check()
  await expect
    .poll(() =>
      JSON.parse(new URL(page.url()).searchParams.get('attributes') || '{}'),
    )
    .toEqual({
      1: { values: ['gray'] },
      2: { values: ['white'] },
      3: { values: ['false'] },
    })
  for (const [group, label, id] of [
    ['Длина · мм', '0', '4'],
    ['Длина · мм', '600', '4'],
    ['Толщина · мм', '0.5', '5'],
    ['Дата выпуска', '2026-01-01', '6'],
    ['Дата выпуска', '2026-12-31', '6'],
    ['Рисунок', 'камень', '7'],
    ['Описание', 'матовая', '8'],
  ]) {
    await form
      .getByRole('group', { name: group, exact: true })
      .getByLabel(label, { exact: true })
      .check()
    await expect(
      form
        .getByRole('group', { name: group, exact: true })
        .getByLabel(label, { exact: true }),
    ).toBeChecked()
    await expect
      .poll(
        () =>
          JSON.parse(
            new URL(page.url()).searchParams.get('attributes') || '{}',
          )[id]?.values || [],
      )
      .toContain(label)
  }
  await expect(
    form.locator('.attribute-filter input:not([type=checkbox])'),
  ).toHaveCount(0)
  await expect
    .poll(() =>
      JSON.parse(new URL(page.url()).searchParams.get('attributes') || '{}'),
    )
    .toEqual({
      1: { values: ['gray'] },
      2: { values: ['white'] },
      3: { values: ['false'] },
      4: { values: ['0', '600'] },
      5: { values: ['0.5'] },
      6: { values: ['2026-01-01', '2026-12-31'] },
      7: { values: ['камень'] },
      8: { values: ['матовая'] },
    })
})

test('a cancelled mobile collection lookup cannot replace metadata after category navigation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 900 })
  await page.goto('/catalog?category=tile')
  await page.getByRole('button', { name: 'Фильтры', exact: true }).click()
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => (release = resolve))
  const staleLookup = (url: URL) =>
    url.pathname === '/api/v1/catalog/filter-options' &&
    url.searchParams.get('brand') === 'empty' &&
    url.searchParams.get('category') === 'tile'
  await page.route(staleLookup, async (route) => {
    await gate
    await route.fulfill({
      json: {
        category_navigation: { brand: null, total: 0, categories: [] },
        filters: {
          brands: [],
          attributes: [],
          collections: [
            { id: 99, name: 'Устаревшая коллекция', brand_slug: 'empty' },
          ],
        },
      },
    })
  })
  const form = page.getByRole('complementary')
  try {
    await Promise.all([
      page.waitForRequest((request) => staleLookup(new URL(request.url()))),
      selectChoice(
        page
          .getByRole('dialog')
          .getByRole('combobox', { name: 'Бренд', exact: true }),
        'Другой бренд',
      ),
    ])
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.setViewportSize({ width: 1280, height: 900 })
    await page
      .getByRole('navigation', { name: 'Категории каталога' })
      .getByRole('link', { name: 'Мозаика', exact: true })
      .click()
    await expect(page).toHaveURL(/\/catalog\?category=mosaic/)
    await expect(
      form.getByRole('combobox', { name: 'Бренд', exact: true }),
    ).toHaveText('Все бренды')
    await expect(
      form.getByRole('combobox', { name: 'Коллекция', exact: true }),
    ).toBeDisabled()
  } finally {
    release()
  }
  await page.unrouteAll({ behavior: 'wait' })
  await expect(
    form
      .getByRole('listbox', {
        name: 'Коллекция',
        exact: true,
        includeHidden: true,
      })
      .getByRole('option', { name: 'Устаревшая коллекция', exact: true }),
  ).toHaveCount(0)
})
