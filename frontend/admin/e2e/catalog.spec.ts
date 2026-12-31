import AxeBuilder from './approvedAccessibility'
import { expect, test } from './fixtures'
import {
  attribute,
  mockCatalogApi,
  optionalSelectAttribute,
} from './catalogApi'
import { createDeferredApiRequests } from './deferredApi'
import { mockAttributesWorkspace } from './attributesWorkspaceApi'

const catalogRoutes = [
  {
    path: '/products',
    apiPath: '/admin/products',
    heading: 'Товары',
    item: 'Монте Тиберио',
    loadingLabel: 'Загрузка товаров…',
  },
  {
    path: '/categories',
    apiPath: '/admin/categories/overview',
    heading: 'Категории',
    item: 'Керамогранит',
    loadingLabel: 'Загрузка категорий…',
  },
  {
    path: '/brands',
    apiPath: '/admin/brands',
    heading: 'Бренды',
    item: 'Kerama Marazzi',
    loadingLabel: 'Загрузка брендов…',
  },
  {
    path: '/attribute-groups',
    apiPath: '/admin/attribute-groups',
    heading: 'Характеристики',
    item: 'Ширина',
    loadingLabel: 'Загрузка характеристик…',
  },
  {
    path: '/attributes',
    apiPath: '/admin/attributes',
    heading: 'Характеристики',
    item: 'Ширина',
    loadingLabel: 'Загрузка характеристик…',
  },
] as const

for (const route of catalogRoutes) {
  test(`authenticated ${route.path} flow renders data without serious accessibility violations`, async ({
    page,
  }) => {
    await mockCatalogApi(page)
    await page.goto(route.path)

    await expect(page).toHaveURL(route.path)
    await expect(
      page.getByRole('heading', { level: 1, name: route.heading }),
    ).toBeVisible()
    await expect(
      page.getByText(route.item, { exact: false }).first(),
    ).toBeVisible()

    const axe = new AxeBuilder({ page })
    // Keep the owner-approved palette; color contrast is documented separately.
    const results = await axe.analyze()
    expect(
      results.violations.filter((violation) =>
        ['serious', 'critical'].includes(violation.impact ?? ''),
      ),
    ).toEqual([])
  })
}

for (const route of catalogRoutes) {
  test(`${route.path} shows a full visible loading state without responsive overflow`, async ({
    page,
  }) => {
    const deferredRequests = createDeferredApiRequests()
    await mockCatalogApi(page, { deferredRequests })

    for (const width of [320, 640, 768, 1024, 1280]) {
      const request = deferredRequests.defer(route.apiPath)
      await page.setViewportSize({ width, height: 720 })
      await page.goto(route.path, { waitUntil: 'commit' })
      await request.requested

      const status = page
        .getByRole('status')
        .filter({ hasText: route.loadingLabel })
      await expect(status).toBeVisible()
      const loadingBox = await status.boundingBox()
      expect(loadingBox?.height).toBeGreaterThanOrEqual(100)
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true)
      request.release()
      await expect(
        page
          .getByText(route.item, { exact: false })
          .filter({ visible: true })
          .first(),
      ).toBeVisible()
    }
  })
}

for (const route of [
  { path: '/products', nextItem: 'Про Стоун' },
  { path: '/brands', nextItem: 'Italon' },
] as const) {
  test(`${route.path} pagination requests and renders page two`, async ({
    page,
  }) => {
    await mockCatalogApi(page)
    await page.goto(route.path)
    const requestPromise = page.waitForRequest((request) => {
      const url = new URL(request.url())
      return (
        url.pathname.endsWith(`/admin${route.path}`) &&
        url.searchParams.get('page') === '2'
      )
    })
    await page.getByRole('button', { name: 'Следующая страница' }).click()
    await requestPromise
    await expect(
      page.getByText(route.nextItem, { exact: false }).first(),
    ).toBeVisible()
    await expect(page.getByLabel('Текущая страница 2 из 2')).toBeVisible()
  })
}

for (const path of ['/attributes', '/attribute-groups'] as const) {
  test(`${path} loads all API pages for both characteristics and groups`, async ({
    page,
  }) => {
    await mockAttributesWorkspace(page)
    const requested: string[] = []
    page.on('request', (request) => requested.push(request.url()))
    await page.goto(path)
    await expect(
      page.getByRole('article', {
        name: 'Характеристика Примечание',
        exact: true,
      }),
    ).toBeVisible()
    await expect(
      page
        .getByRole('navigation', { name: 'Группы характеристик' })
        .getByRole('button', { name: /^Пустая группа/ }),
    ).toBeVisible()
    for (const endpoint of ['/admin/attributes', '/admin/attribute-groups']) {
      expect(
        requested.some((value) => {
          const url = new URL(value)
          return (
            url.pathname.endsWith(endpoint) &&
            url.searchParams.get('page') === '2'
          )
        }),
      ).toBe(true)
    }
  })
}

test('catalog route guards require an authenticated user with catalog permission', async ({
  context,
  browserIssueGuard,
}) => {
  browserIssueGuard.allowApiError(401, '/api/v1/admin/auth/me')
  const unauthenticated = await context.newPage()
  await mockCatalogApi(unauthenticated, { auth: 'unauthenticated' })
  await unauthenticated.goto('/products')
  await expect(unauthenticated).toHaveURL('/login')
  await unauthenticated.close()

  const forbidden = await context.newPage()
  await mockCatalogApi(forbidden, { auth: 'forbidden' })
  await forbidden.goto('/products')
  await expect(forbidden).toHaveURL('/403')
  await forbidden.close()
})

test('compact navigation leaves the keyboard flow while closed and restores focus after dismissal', async ({
  page,
}) => {
  await mockCatalogApi(page)

  for (const width of [320, 640, 768, 1023]) {
    await page.setViewportSize({ width, height: 720 })
    await page.goto('/products')

    const panel = page.locator(
      '.admin-navigation-panel, #admin-navigation-panel',
    )
    const openButton = page.getByRole('button', {
      name: 'Открыть меню',
      includeHidden: true,
    })
    await expect(panel).toBeHidden()
    await expect(openButton).toHaveAttribute('aria-expanded', 'false')
    await expect(openButton).toHaveAttribute(
      'aria-controls',
      'admin-navigation-panel',
    )
    await expect(
      page.getByRole('navigation', { name: 'Основная навигация' }),
    ).toHaveCount(0)

    await openButton.focus()
    await page.keyboard.press('Tab')
    expect(
      (await panel.count()) === 0 ||
        (await panel.evaluate(
          (element) => !element.contains(document.activeElement),
        )),
    ).toBe(true)

    await openButton.click()
    await expect(panel).toBeVisible()
    await expect(openButton).toHaveAttribute('aria-expanded', 'true')
    const closeButton = page.getByRole('button', { name: 'Закрыть меню' })
    await expect(closeButton).toBeFocused()

    const focusable = panel.locator(
      'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )
    await focusable.first().focus()
    await page.keyboard.press('Shift+Tab')
    await expect(focusable.last()).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(focusable.first()).toBeFocused()

    await expect(page.getByRole('tooltip')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(panel).toBeHidden()
    await expect(openButton).toHaveAttribute('aria-expanded', 'false')
    await expect(openButton).toBeFocused()

    await openButton.click()
    await page
      .getByTestId('navigation-backdrop')
      .click({ position: { x: width - 10, y: 10 } })
    await expect(panel).toBeHidden()
    await expect(openButton).toBeFocused()

    await openButton.click()
    await panel.getByRole('link', { name: 'Бренды', exact: true }).click()
    await expect(page).toHaveURL('/brands')
    await expect(panel).toBeHidden()
    await expect(openButton).toHaveAttribute('aria-expanded', 'false')
    await expect(openButton).toBeFocused()
  }
})

test('desktop grouped navigation supports keyboard selection, active links, and dismissal', async ({
  page,
}) => {
  await mockCatalogApi(page)
  await page.setViewportSize({ width: 1280, height: 480 })
  await page.goto('/products')

  const navigation = page.getByRole('navigation', {
    name: 'Основная навигация',
  })
  const products = navigation.getByRole('button', {
    name: 'Товары',
    exact: true,
  })
  const management = navigation.getByRole('button', { name: 'Управление' })
  const panel = page.locator('.admin-navigation-panel, #admin-navigation-panel')
  await expect(page.locator('#admin-sidebar')).toHaveCount(0)
  await expect(products).toHaveAttribute('aria-expanded', 'false')
  await expect(products).toHaveAttribute(
    'aria-controls',
    'admin-navigation-products-panel',
  )
  await products.focus()
  await page.keyboard.press('Enter')
  await expect(panel).toBeVisible()
  await expect(products).toHaveAttribute('aria-expanded', 'true')
  const activeProduct = panel.getByRole('link', { name: 'Список товаров' })
  await expect(activeProduct).toHaveAttribute('aria-current', 'page')
  await expect(panel.locator('a svg')).toHaveCount(0)
  await panel.getByRole('link', { name: 'Бренды', exact: true }).click()
  await expect(page).toHaveURL('/brands')
  await expect(panel).toBeHidden()

  await products.click()
  await expect(panel.getByRole('link', { name: 'Бренды' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(activeProduct).not.toHaveAttribute('aria-current', 'page')
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await expect(products).toBeFocused()

  await products.click()
  await page.mouse.click(1270, 470)
  await expect(panel).toBeHidden()
  await expect(products).toBeFocused()

  await products.click()
  await management.click()
  await expect(products).toHaveAttribute('aria-expanded', 'false')
  await expect(management).toHaveAttribute('aria-expanded', 'true')
  await expect(panel.getByRole('link', { name: 'Список товаров' })).toHaveCount(
    0,
  )
  const uiKitLink = panel.getByRole('link', { name: 'UI-kit', exact: true })
  await expect(uiKitLink).toBeVisible()
  await uiKitLink.click()
  await expect(page).toHaveURL('/ui-kit')
  await expect(panel).toBeHidden()
  await expect(
    page.getByRole('heading', { level: 1, name: 'UI-kit' }),
  ).toBeVisible()
})

for (const width of [320, 640, 768, 1024, 1280]) {
  test(`product destructive action uses the shared accessible confirmation flow at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await mockCatalogApi(page)
    await page.goto('/products')

    const deleteButton = page.getByRole('button', {
      name: 'Удалить товар Монте Тиберио',
    })
    const actions = page.getByRole('button', {
      name: 'Действия товара Монте Тиберио',
      exact: true,
    })
    await actions.click()
    await expect(deleteButton).toBeVisible()
    await expect(deleteButton.locator('svg')).toBeVisible()

    await deleteButton.click()
    let dialog = page.getByRole('dialog', { name: 'Удалить товар?' })
    await expect(dialog).toContainText(
      'Будет удалена только эта продаваемая позиция.',
    )
    const description = dialog.locator('#confirm-dialog-description')
    await expect(description).toHaveClass(/text-sm leading-6 text-gray-500/)
    await expect(dialog.getByRole('status')).toHaveCount(0)
    const cancelButton = dialog.getByRole('button', { name: 'Отмена' })
    const confirmButton = dialog.getByRole('button', {
      name: 'Удалить',
      exact: true,
    })
    await expect(cancelButton).toBeVisible()
    await expect(confirmButton).toBeVisible()
    const buttonRows = await Promise.all(
      [cancelButton, confirmButton].map((button) =>
        button.evaluate((element) =>
          Math.round(element.getBoundingClientRect().y),
        ),
      ),
    )
    expect(buttonRows[0]).toBe(buttonRows[1])

    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(actions).toBeFocused()

    await actions.click()
    await deleteButton.click()
    dialog = page.getByRole('dialog', { name: 'Удалить товар?' })
    const deleteRequest = page.waitForRequest(
      (request) =>
        request.method() === 'DELETE' &&
        new URL(request.url()).pathname.endsWith('/admin/products/1'),
    )
    await dialog.getByRole('button', { name: 'Удалить', exact: true }).click()
    await deleteRequest
    await expect(dialog).toBeHidden()
  })
}

test('product filters apply dynamically and reset to the first page', async ({
  page,
  browserIssueGuard,
}) => {
  browserIssueGuard.allowApiError(500, '/api/v1/admin/products')
  const deferredRequests = createDeferredApiRequests()
  const initialProducts = deferredRequests.defer('/admin/products')
  await mockCatalogApi(page, { deferredRequests })
  await page.goto('/products')
  await initialProducts.requested
  await expect(page.getByTestId('product-count')).toHaveText(
    'Обновляем количество товаров…',
  )
  initialProducts.release()
  await expect(page.getByText('Монте Тиберио', { exact: true })).toBeVisible()
  await expect(page.getByTestId('product-count')).toHaveText(
    'Всего товаров в каталоге: 16',
  )

  const categoryRequest = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return (
      url.pathname.endsWith('/admin/products') &&
      url.searchParams.get('per_page') !== '1' &&
      url.searchParams.get('category_id') === '1'
    )
  })
  await page.getByRole('button', { name: /^Фильтры/ }).click()
  await page.getByLabel('Категория').click()
  await page.getByRole('button', { name: 'Керамогранит', exact: true }).click()
  await categoryRequest
  await expect(page.getByTestId('product-count')).toHaveText(
    'Найдено товаров: 16',
  )

  const activityRequest = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return (
      url.pathname.endsWith('/admin/products') &&
      url.searchParams.get('per_page') !== '1' &&
      url.searchParams.get('is_active') === '1'
    )
  })
  await page
    .getByRole('radio', { name: 'Активные', exact: true })
    .locator('..')
    .click()
  await activityRequest

  const saleRequest = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return (
      url.pathname.endsWith('/admin/products') &&
      url.searchParams.get('per_page') !== '1' &&
      url.searchParams.get('is_on_sale') === '1'
    )
  })
  await page
    .getByRole('radio', { name: 'Распродажа', exact: true })
    .locator('..')
    .click()
  await saleRequest

  const requestPromise = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return (
      url.pathname.endsWith('/admin/products') &&
      url.searchParams.get('per_page') !== '1' &&
      url.searchParams.get('search') === 'монте'
    )
  })
  await page.getByRole('search').getByLabel('Поиск').fill('монте')
  const request = await requestPromise
  const query = new URL(request.url()).searchParams
  expect(query.get('category_id')).toBe('1')
  expect(query.get('is_active')).toBe('1')
  expect(query.get('is_on_sale')).toBe('1')
  expect(query.has('page')).toBe(false)
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'Найдено товаров: 16. Показано 1–1.' }),
  ).toBeAttached()
  await expect(
    page.getByRole('search').getByText('Остаток', { exact: true }),
  ).toHaveCount(0)
  await expect(
    page.getByRole('search').getByText('Цена от', { exact: true }),
  ).toHaveCount(0)

  const resetRequest = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return (
      url.pathname.endsWith('/admin/products') &&
      url.searchParams.get('per_page') !== '1' &&
      !url.searchParams.has('search') &&
      !url.searchParams.has('category_id') &&
      !url.searchParams.has('is_active') &&
      !url.searchParams.has('is_on_sale')
    )
  })
  await page.getByRole('button', { name: 'Сбросить фильтры' }).click()
  await resetRequest
  await expect(page.getByRole('search').getByLabel('Поиск')).toHaveValue('')
  await expect(page.getByLabel('Категория')).toContainText('Все категории')
  await expect(page.getByRole('radio', { name: 'Все' }).first()).toBeChecked()
  await expect(page.getByTestId('product-count')).toHaveText(
    'Всего товаров в каталоге: 16',
  )

  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 720 })
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
    await expect(page.getByRole('search')).toBeVisible()
    await expect(page.getByRole('group', { name: 'Активность' })).toBeVisible()
    await expect(page.getByRole('group', { name: 'Распродажа' })).toBeVisible()
    for (const radioCard of await page
      .getByRole('search')
      .getByRole('radio')
      .locator('..')
      .all()) {
      expect(
        await radioCard.evaluate(
          (element) => element.scrollWidth <= element.clientWidth,
        ),
      ).toBe(true)
    }
  }

  await page.route('**/api/v1/admin/products?*', async (route) => {
    const query = new URL(route.request().url()).searchParams
    if (query.get('brand_id') === '1') {
      await route.fulfill({
        status: 500,
        json: {
          error: { message: 'Не удалось обновить товары.', details: {} },
        },
      })
      return
    }
    await route.fallback()
  })
  await page.getByLabel('Бренд').click()
  await page
    .getByRole('button', { name: 'Kerama Marazzi', exact: true })
    .click()
  await expect(page.getByRole('alert')).toContainText(
    'Не удалось обновить товары.',
  )
  await expect(page.getByTestId('product-count')).toHaveText(
    'Количество товаров недоступно',
  )
})

test('all-products Excel export ignores the current page filters', async ({
  page,
}) => {
  const deferredRequests = createDeferredApiRequests()
  await mockCatalogApi(page, { deferredRequests })
  await page.goto('/products')
  await expect(page.getByText('Монте Тиберио', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: /^Фильтры/ }).click()
  await page.getByLabel('Категория').click()
  await page.getByRole('button', { name: 'Керамогранит', exact: true }).click()
  await page
    .getByRole('radio', { name: 'Активные', exact: true })
    .locator('..')
    .click()
  await page.getByRole('search').getByLabel('Поиск').fill('монте')

  const requestPromise = page.waitForRequest((request) =>
    new URL(request.url()).pathname.endsWith('/admin/products/export'),
  )
  const downloadPromise = page.waitForEvent('download')
  const exportRequest = deferredRequests.defer('/admin/products/export')
  await page.getByRole('button', { name: 'Скачать', exact: true }).click()
  await page
    .getByRole('button', { name: 'Все товары в Excel', exact: true })
    .click()
  const request = await requestPromise
  await exportRequest.requested
  await expect(page.getByRole('button', { name: 'Экспорт…' })).toHaveAttribute(
    'aria-busy',
    'true',
  )
  await page.getByRole('button', { name: 'Сбросить фильтры' }).click()
  exportRequest.release()
  const download = await downloadPromise
  const query = new URL(request.url()).searchParams

  expect(query.size).toBe(0)
  expect(query.has('page')).toBe(false)
  expect(download.suggestedFilename()).toBe('products-2026-09-01-120000.xlsx')
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'Все товары экспортированы в Excel.' }),
  ).toBeVisible()
})

test('product table sorts through the API and remains usable at supported widths', async ({
  page,
  browserIssueGuard,
}) => {
  browserIssueGuard.allowApiError(500, '/api/v1/admin/products')
  await mockCatalogApi(page)
  const initialRequest = page.waitForRequest((request) =>
    new URL(request.url()).pathname.endsWith('/admin/products'),
  )
  await page.goto('/products')
  const initialQuery = new URL((await initialRequest).url()).searchParams
  expect(initialQuery.get('sort')).toBe('created_at')
  expect(initialQuery.get('direction')).toBe('desc')

  const sorting = page.getByRole('button', { name: /^Сортировка:/ })
  await expect(sorting).toContainText('Создан: сначала новые')
  await sorting.click()
  const ascendingCreatedRequest = page.waitForRequest((request) => {
    const query = new URL(request.url()).searchParams
    return (
      query.get('sort') === 'created_at' && query.get('direction') === 'asc'
    )
  })
  await page.getByRole('menuitemradio', { name: 'Сначала старые' }).click()
  await ascendingCreatedRequest
  await expect(sorting).toContainText('Создан: сначала старые')
  await page.keyboard.press('Escape')

  const nameHeader = page.getByRole('columnheader', { name: /Наименование/ })
  const nameRequest = page.waitForRequest((request) => {
    const query = new URL(request.url()).searchParams
    return query.get('sort') === 'name' && query.get('direction') === 'asc'
  })
  await nameHeader.getByRole('button', { name: 'Наименование' }).click()
  await nameRequest
  await expect(nameHeader).toHaveAttribute('aria-sort', 'ascending')

  await page.route('**/api/v1/admin/products?*', async (route) => {
    const query = new URL(route.request().url()).searchParams
    if (query.get('sort') === 'updated_at') {
      await route.fulfill({
        status: 500,
        json: {
          error: { message: 'Сортировка временно недоступна.', details: {} },
        },
      })
      return
    }
    await route.fallback()
  })
  await sorting.click()
  await page
    .getByRole('menuitemradio', { name: 'Дате изменения', exact: true })
    .click()
  await expect(page.getByRole('alert')).toContainText(
    'Сортировка временно недоступна.',
  )
  await expect(nameHeader).toHaveAttribute('aria-sort', 'ascending')
  await expect(sorting).toContainText('Название: А–Я')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /^Фильтры/ }).click()

  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 720 })
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
    const tableRegion = page.getByRole('region', { name: 'Таблица товаров' })
    const productName = page.getByText('Монте Тиберио', { exact: true }).first()
    const editAction = page.getByRole('button', {
      name: 'Редактировать товар Монте Тиберио',
    })
    await expect(tableRegion).toBeVisible()
    await tableRegion.evaluate((element) => {
      element.scrollLeft = 0
    })
    const regionBox = await tableRegion.boundingBox()
    const nameBox = await productName.boundingBox()
    const initialActionBox = await editAction.boundingBox()
    expect(nameBox!.x + nameBox!.width).toBeLessThanOrEqual(
      regionBox!.x + regionBox!.width,
    )
    const tableWidth = await tableRegion
      .locator('table')
      .evaluate((element) => element.getBoundingClientRect().width)
    if (tableWidth <= regionBox!.width) {
      expect(initialActionBox!.x + initialActionBox!.width).toBeLessThanOrEqual(
        regionBox!.x + regionBox!.width,
      )
    }
    await tableRegion.focus()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Shift+Tab')
    await expect(tableRegion).toBeFocused()
    expect(
      await tableRegion.evaluate(
        (element) => getComputedStyle(element).boxShadow,
      ),
    ).toContain('inset')
    await tableRegion.evaluate((element) => {
      element.scrollLeft = element.scrollWidth
    })
    const scrolledActionBox = await editAction.boundingBox()
    expect(scrolledActionBox!.x).toBeGreaterThanOrEqual(regionBox!.x)
    expect(scrolledActionBox!.x + scrolledActionBox!.width).toBeLessThanOrEqual(
      regionBox!.x + regionBox!.width,
    )
  }
})

test('product table wraps the full product name without truncation', async ({
  page,
}) => {
  const longName =
    'Керамогранит коллекционный полированный с декоративной фактурой белого мрамора'
  await mockCatalogApi(page, { sourceProduct: { name: longName } })
  await page.goto('/products')

  const productName = page
    .locator('tbody tr')
    .first()
    .locator('td')
    .first()
    .locator('p')
    .first()
  await expect(productName).toHaveText(longName)
  const metrics = await productName.evaluate((element) => ({
    height: element.clientHeight,
    lineHeight: Number.parseFloat(getComputedStyle(element).lineHeight),
    overflow: element.scrollWidth > element.clientWidth,
  }))
  expect(metrics.height).toBeGreaterThan(metrics.lineHeight)
  expect(metrics.overflow).toBe(false)

  const accessibility = await new AxeBuilder({ page })
    .include('[aria-label="Таблица товаров"]')
    .analyze()
  expect(
    accessibility.violations.filter((violation) =>
      ['serious', 'critical'].includes(violation.impact ?? ''),
    ),
  ).toEqual([])
})

test('product table keeps SKU and article together without dropping either value', async ({
  page,
}) => {
  await mockCatalogApi(page)
  await page.goto('/products')

  await expect(
    page.getByRole('columnheader', { name: /SKU \/ артикул/ }),
  ).toBeVisible()
  const productRow = page
    .locator('tbody tr')
    .filter({ hasText: 'Монте Тиберио' })
    .first()
  const identity = productRow.getByRole('cell').filter({ hasText: 'KM-100' })
  await expect(identity).toBeVisible()
  await expect(identity).toContainText('MONTE-TIBERIO')
})

test('product card integrates all tabs and its selectors', async ({ page }) => {
  await mockCatalogApi(page)
  await page.goto('/products')
  await page.getByRole('button', { name: 'Редактировать товар' }).click()

  const dialog = page.getByRole('dialog', { name: 'Монте Тиберио' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByLabel('Категория')).toContainText('Керамогранит')
  await expect(dialog.getByLabel('Бренд')).toContainText('Kerama Marazzi')
  await dialog.getByRole('button', { name: 'Бренд', exact: true }).click()
  await expect(dialog.locator('.max-h-64 button')).toHaveText([
    'Без бренда',
    'Italon',
    'Kerama Marazzi',
  ])
  await dialog.getByRole('button', { name: 'Бренд', exact: true }).click()
  await dialog
    .getByRole('button', { name: 'Единица продажи', exact: true })
    .click()
  await expect(dialog.locator('.max-h-64 button')).toHaveText([
    'Квадратный метр',
    'Килограмм',
    'Комплект',
    'Литр',
    'Погонный метр',
    'Упаковка',
    'Штука',
  ])
  await dialog
    .getByRole('button', { name: 'Единица продажи', exact: true })
    .click()
  await dialog.getByRole('button', { name: 'Проверка', exact: false }).click()
  await expect(
    dialog.getByText('Не на распродаже', { exact: true }),
  ).toBeVisible()
  const dialogA11y = await new AxeBuilder({ page })
    .include('[role="dialog"]')
    .analyze()
  expect(
    dialogA11y.violations.filter((violation) =>
      ['serious', 'critical'].includes(violation.impact ?? ''),
    ),
  ).toEqual([])

  await dialog
    .getByRole('button', { name: 'Характеристики', exact: false })
    .click()
  await expect(
    dialog.getByText('Характеристики принадлежат только этой позиции.'),
  ).toBeVisible()
  await expect(dialog.getByText('общая для группы')).toHaveCount(0)

  const expectations = [
    ['Характеристики', 'Ширина'],
    ['Фото', 'Фото этой позиции'],
    ['Варианты модели', 'Объедините самостоятельные товары'],
    ['Проверка', 'Сопутствующие и рекомендуемые товары'],
    ['Основное и продажа', 'Сохранить и продолжить'],
  ] as const

  for (const [tab, expectedText] of expectations) {
    await dialog.getByRole('button', { name: tab, exact: false }).click()
    if (tab === 'Варианты модели') {
      const hint = dialog.getByRole('button', {
        name: 'Подсказка: Варианты модели',
        exact: true,
      })
      await expect(dialog.getByRole('tooltip')).toHaveCount(0)
      await hint.focus()
      await expect(dialog.getByRole('tooltip')).toContainText(expectedText)
      await page.keyboard.press('Escape')
      await expect(dialog.getByRole('tooltip')).toHaveCount(0)
      await expect(dialog).toBeVisible()
      await expect(hint).toBeFocused()
      continue
    }
    await expect(
      dialog.getByText(expectedText, { exact: false }).first(),
    ).toBeVisible()
  }

  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(
    page.getByRole('button', { name: 'Редактировать товар' }),
  ).toBeFocused()
})

for (const width of [320, 640, 768, 1024, 1280]) {
  test(`group selector menu stays visible and handles Escape at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await mockCatalogApi(page, { sourceProductInGroup: true })
    await page.goto('/products')
    await page
      .getByRole('button', { name: 'Редактировать товар Монте Тиберио' })
      .click()

    const dialog = page.getByRole('dialog', { name: 'Монте Тиберио' })
    await dialog
      .getByRole('button', { name: 'Варианты модели', exact: false })
      .click()
    if (width >= 640) {
      const actions = dialog
        .getByTestId('product-editor-footer')
        .getByRole('button')
        .filter({ hasNotText: /^$/ })
      const tops = await actions.evaluateAll((buttons) =>
        buttons.map((button) => button.getBoundingClientRect().top),
      )
      expect(new Set(tops).size).toBe(1)
    }
    expect(
      await dialog
        .locator('header')
        .first()
        .evaluate((element) => getComputedStyle(element).borderBottomColor),
    ).toBe('rgba(0, 0, 0, 0)')
    expect(
      await dialog
        .locator('nav[aria-label="Этапы карточки товара"]')
        .evaluate((element) => getComputedStyle(element).borderBottomColor),
    ).toBe('rgba(0, 0, 0, 0)')
    expect(
      await dialog
        .getByTestId('product-editor-footer')
        .evaluate((element) => getComputedStyle(element).borderTopColor),
    ).toBe('rgba(0, 0, 0, 0)')
    const selector = dialog.getByRole('button', {
      name: 'Группа товаров',
      exact: true,
    })
    const describesHint = await selector.evaluate((element) => {
      const descriptions = (
        element.getAttribute('aria-describedby') ?? ''
      ).split(/\s+/)
      return descriptions
        .map((id) => document.getElementById(id)?.textContent ?? '')
        .join(' ')
    })
    expect(describesHint).toContain('выберите в списке «Новая группа»')

    await selector.click()
    const menu = page.getByRole('group', {
      name: 'Группа товаров: варианты',
    })
    const newGroupOption = menu.getByRole('button', {
      name: 'Новая группа',
      exact: true,
    })
    await expect(menu).toBeVisible()
    await expect(newGroupOption).toBeVisible()
    expect(
      await menu.getAttribute('data-modal-floating-select-menu'),
    ).not.toBeNull()
    expect(
      await menu
        .locator('.border-b')
        .evaluate((element) => getComputedStyle(element).borderBottomColor),
    ).toBe('rgba(0, 0, 0, 0)')
    const menuIsFloated = await menu.evaluate(
      (element) =>
        element.parentElement === document.body &&
        getComputedStyle(element).position === 'fixed',
    )
    expect(menuIsFloated).toBe(true)
    const optionInViewport = await newGroupOption.evaluate((element) => {
      const rect = element.getBoundingClientRect()
      return rect.top >= 0 && rect.bottom <= window.innerHeight
    })
    expect(optionInViewport).toBe(true)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)

    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(dialog).toBeVisible()
    await expect(selector).toBeFocused()
    await expect(page.getByRole('tooltip')).toHaveCount(0)
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
  })
}

for (const width of [320, 640, 768, 1024, 1280]) {
  test(`grouped product identifies product-specific and shared characteristics at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 })
    await mockCatalogApi(page, {
      sourceProductInGroup: true,
      includeSharedAttribute: true,
      includeOptionalSelectAttribute: true,
    })
    await page.goto('/products')
    await page
      .getByRole('button', { name: 'Редактировать товар Монте Тиберио' })
      .click()

    const dialog = page.getByRole('dialog', { name: 'Монте Тиберио' })
    await dialog
      .getByRole('button', { name: 'Характеристики', exact: false })
      .click()

    await expect(
      dialog.getByText(
        'Общие характеристики автоматически применяются ко всем товарам группы',
      ),
    ).toBeVisible()
    await expect(
      dialog.getByLabel('Ширина (см), для выбора варианта', {
        exact: true,
      }),
    ).toHaveValue('60.00')
    await expect(
      dialog.getByLabel(
        'Тип поверхности и декоративной текстуры, общая для группы',
        { exact: true },
      ),
    ).toHaveValue('Матовая')
    const sharedSelect = dialog.getByRole('button', {
      name: 'Рисунок, общая для группы',
      exact: true,
    })
    await sharedSelect.click()
    const floatingOption = page.getByRole('button', {
      name: 'Камень',
      exact: true,
    })
    await expect(floatingOption).toBeVisible()
    expect(
      await floatingOption.evaluate((element) => {
        const menu = element.closest('.fixed')
        const rect = menu?.getBoundingClientRect()
        return Boolean(
          menu?.parentElement === document.body &&
          rect &&
          rect.top >= 0 &&
          rect.bottom <= window.innerHeight,
        )
      }),
    ).toBe(true)
    expect(
      await dialog.evaluate(
        (element) => element.scrollWidth <= element.clientWidth,
      ),
    ).toBe(true)

    // The trigger remains hovered while focus moves to the floating option.
    // Scan its final approved colors rather than an intermediate transition color.
    await sharedSelect.evaluate(async (element) => {
      await Promise.all(
        element.getAnimations().map((animation) => animation.finished),
      )
    })
    const dialogA11y = await new AxeBuilder({ page })
      .include('[role="dialog"]')
      .include('[data-floating-select-menu]')
      .analyze()
    expect(
      dialogA11y.violations.filter((violation) =>
        ['serious', 'critical'].includes(violation.impact ?? ''),
      ),
    ).toEqual([])
    await expect(floatingOption).toBeFocused()
    await page.keyboard.press('ArrowUp')
    await expect(
      page.getByRole('button', { name: 'Дерево', exact: true }),
    ).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(
      dialog.getByRole('button', {
        name: 'Рисунок, общая для группы',
        exact: true,
      }),
    ).toContainText('Дерево')
    await expect(
      dialog.getByRole('button', {
        name: 'Рисунок, общая для группы',
        exact: true,
      }),
    ).toBeFocused()
  })
}

for (const width of [320, 640, 768, 1024, 1280]) {
  test(`optional select characteristic can be cleared and saved empty at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 })
    await mockCatalogApi(page, { includeOptionalSelectAttribute: true })
    await page.goto('/products')
    await page
      .getByRole('button', { name: 'Редактировать товар Монте Тиберио' })
      .click()

    const dialog = page.getByRole('dialog', { name: 'Монте Тиберио' })
    await dialog
      .getByRole('button', { name: 'Характеристики', exact: false })
      .click()
    const dimensionsSection = dialog.getByRole('region', { name: 'Размеры' })
    const ungroupedSection = dialog.getByRole('region', { name: 'Без группы' })
    await expect(
      dimensionsSection.getByLabel('Ширина (см)', { exact: true }),
    ).toHaveValue('60.00')
    await expect(
      ungroupedSection.getByRole('button', { name: 'Рисунок', exact: true }),
    ).toContainText('Камень')

    const dialogA11y = await new AxeBuilder({ page })
      .include('[role="dialog"]')
      .analyze()
    expect(
      dialogA11y.violations.filter((violation) =>
        ['serious', 'critical'].includes(violation.impact ?? ''),
      ),
    ).toEqual([])

    await dialog
      .getByRole('button', { name: 'Очистить выбор: Рисунок', exact: true })
      .click()
    await expect(
      dialog.getByRole('button', { name: 'Рисунок', exact: true }),
    ).toBeFocused()
    await expect(
      dialog.getByRole('button', { name: 'Рисунок', exact: true }),
    ).toContainText('Выберите значение')
    await expect(
      dialog.getByRole('button', {
        name: 'Очистить выбор: Рисунок',
        exact: true,
      }),
    ).toHaveCount(0)
    expect(
      await dialog.evaluate(
        (element) => element.scrollWidth <= element.clientWidth,
      ),
    ).toBe(true)

    const requestPromise = page.waitForRequest(
      (request) =>
        request.method() === 'PUT' &&
        new URL(request.url()).pathname.endsWith(
          '/admin/products/1/attributes',
        ),
    )
    await dialog.getByRole('button', { name: 'Сохранить и продолжить' }).click()
    const payload = (await requestPromise).postDataJSON() as {
      attributes: Array<{ attribute_id: number; value: unknown }>
    }
    expect(payload.attributes).toContainEqual({
      attribute_id: attribute.id,
      value: 60,
    })
    expect(
      payload.attributes.some(
        (item) => item.attribute_id === optionalSelectAttribute.id,
      ),
    ).toBe(false)
  })
}

test('sale flag can be set while creating a product and is shown in the product list', async ({
  page,
}) => {
  await mockCatalogApi(page, { includeOptionalSelectAttribute: true })
  await page.goto('/products')
  await page.getByRole('button', { name: 'Добавить товар' }).click()

  const dialog = page.getByRole('dialog', { name: 'Новый товар' })
  await dialog.getByLabel('Название').fill('Распродажный керамогранит')
  await dialog.getByLabel('Категория').click()
  await page.getByRole('button', { name: 'Керамогранит', exact: true }).click()
  await expect(dialog.getByLabel('SKU')).toHaveText(
    'Будет назначен автоматически после сохранения',
  )
  await dialog.getByText('Распродажа', { exact: true }).click()
  await expect(
    dialog.getByRole('checkbox', { name: 'Товар участвует в распродаже' }),
  ).toBeChecked()
  await dialog.getByRole('button', { name: 'Сохранить и продолжить' }).click()

  const savedDialog = page.getByRole('dialog', {
    name: 'Распродажный керамогранит',
  })
  await expect(
    savedDialog
      .getByRole('region', { name: 'Размеры' })
      .getByLabel('Ширина (см)', { exact: true }),
  ).toBeVisible()
  await expect(
    savedDialog
      .getByRole('region', { name: 'Без группы' })
      .getByRole('button', { name: 'Рисунок', exact: true }),
  ).toBeVisible()
  await savedDialog
    .getByRole('button', { name: 'Проверка', exact: false })
    .click()
  await expect(
    savedDialog.getByText('Распродажа', { exact: true }),
  ).toBeVisible()
  const productRow = page
    .locator('tbody tr')
    .filter({ hasText: 'Распродажный керамогранит' })
  await expect(
    productRow.getByText('Распродажа', { exact: true }),
  ).toBeVisible()
})

test('editing, hiding and republishing a product keeps the list and stock in sync', async ({
  page,
}) => {
  await mockCatalogApi(page)
  await page.goto('/products')

  const updatedName = 'Монте Тиберио Матовый'
  const productRow = page
    .locator('tbody tr')
    .filter({ hasText: 'Монте Тиберио' })
    .first()
  const waitForUpdate = () =>
    page.waitForRequest(
      (request) =>
        request.method() === 'PATCH' &&
        request.url().endsWith('/admin/products/1'),
    )
  await expect(productRow.getByText('Активен', { exact: true })).toBeVisible()
  await expect(
    productRow.getByRole('cell', { name: '12 м²', exact: true }),
  ).toBeVisible()
  await productRow
    .getByRole('button', { name: 'Редактировать товар Монте Тиберио' })
    .click()

  const editDialog = page.getByRole('dialog', {
    name: 'Монте Тиберио',
    exact: true,
  })
  await editDialog.getByLabel('Название').fill(updatedName)
  const edited = waitForUpdate()
  await editDialog
    .getByRole('button', { name: 'Сохранить и продолжить' })
    .click()
  expect((await edited).postDataJSON()).toEqual({ name: updatedName })
  await expect(productRow.getByTestId('product-name-preview')).toHaveText(
    updatedName,
  )

  const dialog = page.getByRole('dialog', { name: updatedName })
  await expect(
    dialog.getByRole('status').filter({
      hasText: 'Основные и коммерческие данные сохранены.',
    }),
  ).toBeVisible()
  await dialog.getByRole('button', { name: 'Проверка', exact: false }).click()
  await dialog.getByRole('button', { name: 'Скрыть товар' }).click()

  await expect(
    dialog
      .getByRole('status')
      .filter({ hasText: 'Товар скрыт и перемещён в черновики' }),
  ).toBeVisible()
  await expect(dialog.getByText('Скрыт', { exact: true })).toBeVisible()
  await expect(
    dialog.getByRole('button', { name: 'Опубликовать товар' }),
  ).toBeVisible()
  await expect(productRow.getByText('Скрыт', { exact: true })).toBeVisible()
  await expect(
    productRow.getByRole('cell', { name: '12 м²', exact: true }),
  ).toBeVisible()

  const published = waitForUpdate()
  await dialog.getByRole('button', { name: 'Опубликовать товар' }).click()
  expect((await published).postDataJSON()).toEqual({ is_active: true })
  await expect(
    dialog.getByRole('status').filter({ hasText: 'Товар опубликован.' }),
  ).toBeVisible()
  await expect(
    dialog.getByRole('button', { name: 'Скрыть товар' }),
  ).toBeVisible()
  await expect(productRow.getByText('Активен', { exact: true })).toBeVisible()
  await expect(
    productRow.getByRole('cell', { name: '12 м²', exact: true }),
  ).toBeVisible()
})

test('product list thumbnail updates immediately when the primary image changes', async ({
  page,
}) => {
  await mockCatalogApi(page, {
    initialProductImages: [
      {
        id: 1,
        url: '/first-product-image.jpg',
        alt: 'Первое фото',
        is_primary: true,
        sort_order: 0,
      },
      {
        id: 2,
        url: '/second-product-image.jpg',
        alt: 'Второе фото',
        is_primary: false,
        sort_order: 1,
      },
    ],
  })
  await page.goto('/products')

  const productRow = page
    .locator('tbody tr')
    .filter({ hasText: 'Монте Тиберио' })
    .first()
  await expect(productRow.locator('img')).toHaveAttribute(
    'src',
    '/first-product-image.jpg',
  )
  await page
    .getByRole('button', { name: 'Редактировать товар Монте Тиберио' })
    .click()
  const dialog = page.getByRole('dialog', { name: 'Монте Тиберио' })
  await dialog.getByRole('button', { name: 'Фото', exact: false }).click()
  await dialog
    .getByRole('listitem', { name: 'Фото 1, обложка' })
    .press('ArrowDown')
  await dialog.getByRole('button', { name: 'Закрыть карточку товара' }).click()

  await expect(productRow.locator('img')).toHaveAttribute(
    'src',
    '/second-product-image.jpg',
  )
})

test('new product thumbnail appears after its first image is uploaded and the editor closes', async ({
  page,
}) => {
  await mockCatalogApi(page)
  await page.goto('/products')
  await page.getByRole('button', { name: 'Добавить товар' }).click()

  const dialog = page.getByRole('dialog', { name: 'Новый товар' })
  await dialog.getByLabel('Название').fill('Новый керамогранит')
  await dialog.getByLabel('Категория').click()
  await page.getByRole('button', { name: 'Керамогранит', exact: true }).click()
  await expect(dialog.getByLabel('SKU')).toHaveText(
    'Будет назначен автоматически после сохранения',
  )
  await dialog.getByRole('button', { name: 'Сохранить и продолжить' }).click()

  const savedDialog = page.getByRole('dialog', { name: 'Новый керамогранит' })
  await savedDialog
    .getByRole('button', { name: 'Сохранить и продолжить' })
    .click()
  await savedDialog.getByLabel('Файл изображения').setInputFiles({
    name: 'new-tile.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('test image'),
  })
  await savedDialog.getByRole('button', { name: 'Загрузить' }).click()
  await savedDialog
    .getByRole('button', { name: 'Закрыть карточку товара' })
    .click()

  const newProductRow = page
    .locator('tbody tr')
    .filter({ hasText: 'Новый керамогранит' })
  await expect(newProductRow.locator('img')).toHaveAttribute(
    'src',
    '/uploaded-3-1.jpg',
  )
})

test('creating a similar product requires a different name and generates a clean slug', async ({
  page,
}) => {
  const longSourceSku =
    'MONTETIBERIOEXTRALONGSOURCEIDENTIFIERWITHOUTSEPARATORS1234567890'
  await page.setViewportSize({ width: 320, height: 800 })
  await mockCatalogApi(page, { sourceProduct: { sku: longSourceSku } })
  await page.goto('/products')
  await page
    .getByRole('button', { name: 'Действия товара Монте Тиберио', exact: true })
    .click()
  await page
    .getByRole('button', { name: 'Создать похожий товар Монте Тиберио' })
    .click()

  const dialog = page.getByRole('dialog', { name: 'Новый товар' })
  const nameInput = dialog.getByRole('textbox', {
    name: /^Название(?:\s|$)/,
  })
  const slugInput = dialog.getByLabel('URL (slug)')

  await expect(nameInput).toHaveValue('')
  await expect(slugInput).toHaveValue('')
  await dialog
    .getByRole('button', { name: 'Подсказка: Название', exact: true })
    .hover()
  await expect(dialog.getByRole('tooltip')).toHaveText(
    'Укажите название, отличающееся от «Монте Тиберио».',
  )
  await page.keyboard.press('Escape')
  await expect(
    dialog
      .getByRole('status')
      .filter({ hasText: 'URL сформируется из названия' }),
  ).toBeVisible()

  await nameInput.fill(' МОНТЕ  ТИБЕРИО ')
  await dialog.getByRole('button', { name: 'Сохранить и продолжить' }).click()
  await expect(dialog.getByRole('alert')).toContainText(
    'Название должно отличаться от исходного товара',
  )

  await nameInput.fill('Монте Тиберио Светлый')
  await expect(slugInput).toHaveValue('monte-tiberio-svetlyy')
  await expect(dialog.getByRole('alert')).toHaveCount(0)

  await dialog.getByRole('button', { name: 'Сохранить и продолжить' }).click()
  const savedDialog = page.getByRole('dialog', {
    name: 'Монте Тиберио Светлый',
  })
  await expect(savedDialog.getByLabel('Ширина (см)')).toHaveValue('60.00')
  await savedDialog
    .getByRole('button', { name: 'Варианты модели', exact: false })
    .click()
  await expect(
    savedDialog.getByRole('checkbox', {
      name: new RegExp(`Монте Тиберио · ${longSourceSku}$`),
    }),
  ).toBeChecked()
  await expect(
    savedDialog.getByRole('checkbox', {
      name: /Монте Тиберио Светлый · 1000001$/,
    }),
  ).toBeChecked()
  const copyStatus = savedDialog
    .getByRole('status')
    .filter({ hasText: 'Исходный товар' })
  await expect(copyStatus).toContainText(longSourceSku)
  await expect(savedDialog.getByLabel('Группа товаров')).toContainText(
    'Новая группа',
  )
  expect(
    await savedDialog.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true)
  expect(
    await copyStatus.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true)
})

test('a similar product is prepared for the source product existing group', async ({
  page,
}) => {
  await mockCatalogApi(page, { sourceProductInGroup: true })
  await page.goto('/products')
  await page
    .getByRole('button', { name: 'Действия товара Монте Тиберио', exact: true })
    .click()
  await page
    .getByRole('button', { name: 'Создать похожий товар Монте Тиберио' })
    .click()

  const dialog = page.getByRole('dialog', { name: 'Новый товар' })
  await dialog
    .getByRole('textbox', { name: 'Название', exact: true })
    .fill('Монте Тиберио Светлый')
  await dialog.getByRole('button', { name: 'Сохранить и продолжить' }).click()
  const savedDialog = page.getByRole('dialog', {
    name: 'Монте Тиберио Светлый',
  })
  await savedDialog
    .getByRole('button', { name: 'Варианты модели', exact: false })
    .click()

  await expect(savedDialog.getByLabel('Группа товаров')).toContainText(
    'Монте Тиберио · MONTE-TIBERIO-GROUP',
  )
  await expect(
    savedDialog.getByRole('checkbox', {
      name: /Монте Тиберио · MONTE-TIBERIO/,
    }),
  ).toBeChecked()
  await expect(
    savedDialog.getByRole('checkbox', {
      name: /Монте Тиберио Тёмный · MONTE-TIBERIO-DARK/,
    }),
  ).toBeChecked()
  await expect(
    savedDialog.getByRole('checkbox', {
      name: /Монте Тиберио Светлый · 1000001$/,
    }),
  ).toBeChecked()
  await expect(
    savedDialog.getByRole('status').filter({ hasText: 'Исходный товар' }),
  ).toContainText('подготовлен для добавления в существующую группу')
})

test('dialog stays open when text selection leaves the panel and still closes on an intentional backdrop click', async ({
  page,
}) => {
  await mockCatalogApi(page)
  await page.goto('/products')
  await page.getByRole('button', { name: 'Редактировать товар' }).click()

  const dialog = page.getByRole('dialog', { name: 'Монте Тиберио' })
  const nameInput = dialog.getByLabel('Название')
  const inputBox = await nameInput.boundingBox()
  expect(inputBox).not.toBeNull()

  await page.mouse.move(
    inputBox!.x + inputBox!.width / 2,
    inputBox!.y + inputBox!.height / 2,
  )
  await page.mouse.down()
  await page.mouse.move(5, 5)
  await page.mouse.up()

  await expect(dialog).toBeVisible()
  await expect(nameInput).toHaveValue('Монте Тиберио')

  await page.mouse.click(5, 5)
  await expect(dialog).toBeHidden()
})

for (const width of [320, 640, 768, 1024, 1280]) {
  test(`product editor remains usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await mockCatalogApi(page)
    await page.goto('/products')
    await page.getByRole('button', { name: 'Редактировать товар' }).click()
    const dialog = page.getByRole('dialog', { name: 'Монте Тиберио' })
    const editorBody = dialog.getByTestId('product-editor-body')
    const editorFooter = dialog.getByTestId('product-editor-footer')

    await expect(
      editorFooter.getByRole('button', { name: 'Сохранить и продолжить' }),
    ).toBeVisible()
    if (width === 320) {
      const footerTop = await editorFooter.evaluate(
        (element) => element.getBoundingClientRect().top,
      )
      expect(
        await editorBody.evaluate(
          (element) => element.scrollHeight > element.clientHeight,
        ),
      ).toBe(true)
      await editorBody.evaluate((element) => {
        element.scrollTop = element.scrollHeight
      })
      expect(
        await editorBody.evaluate((element) => element.scrollTop),
      ).toBeGreaterThan(0)
      expect(
        await editorFooter.evaluate(
          (element) => element.getBoundingClientRect().top,
        ),
      ).toBe(footerTop)
    }

    for (const step of [
      'Основное и продажа',
      'Характеристики',
      'Фото',
      'Варианты модели',
      'Проверка',
    ]) {
      await dialog.getByRole('button', { name: step, exact: false }).click()
      expect(
        await dialog.evaluate(
          (element) => element.scrollWidth <= element.clientWidth,
        ),
      ).toBe(true)
      expect(
        await editorFooter.evaluate(
          (element) => element.scrollWidth <= element.clientWidth,
        ),
      ).toBe(true)
      for (const button of await editorFooter.getByRole('button').all())
        await expect(button).toBeVisible()
      if (step === 'Фото') {
        const longFileName =
          'очень-длинное-название-фотографии-керамогранита-с-ракурсом-и-деталями-поверхности.jpg'
        await expect(
          dialog.getByText(
            'Формат — JPEG, JPG, PNG, WebP. Размер — не больше 10 МБ.',
          ),
        ).toBeVisible()
        await expect(
          dialog.getByRole('button', {
            name: /Выберите или перетащите фото|Отпустите фото/,
          }),
        ).toBeVisible()
        const uploadButton = dialog.getByRole('button', { name: 'Загрузить' })
        await expect(uploadButton).toHaveCount(0)
        await expect(dialog.getByLabel('Alt-текст')).toHaveCount(0)
        await dialog.getByLabel('Файл изображения').setInputFiles({
          name: longFileName,
          mimeType: 'image/jpeg',
          buffer: Buffer.from('test image'),
        })
        await expect(dialog.locator('output')).toHaveText(longFileName)
        expect(
          await dialog
            .locator('output')
            .evaluate((element) => element.scrollWidth <= element.clientWidth),
        ).toBe(true)
        await expect(uploadButton).toBeEnabled()
        await uploadButton.click()
        await expect(dialog.locator('output')).toHaveText('Файл не выбран')
        await expect(uploadButton).toHaveCount(0)
      }
      if (step === 'Проверка') {
        await expect(
          dialog.getByRole('heading', { name: 'Информация о товаре' }),
        ).toBeVisible()
        await expect(
          dialog.getByRole('textbox', {
            name: 'SKU товара для добавления',
            exact: true,
          }),
        ).toBeVisible()
        expect(
          await dialog.locator('#product-review').evaluate((element) => {
            const summary = element
              .querySelector('#product-review-summary')!
              .getBoundingClientRect()
            const relations = element
              .querySelector('#product-review-relations')!
              .getBoundingClientRect()
            return relations.top >= summary.bottom
          }),
        ).toBe(true)
      }
    }

    await expect(
      dialog.getByRole('heading', {
        name: 'Сопутствующие и рекомендуемые товары',
      }),
    ).toBeVisible()
  })
}

test('categories, brands, groups, and attributes expose their dialog and selector flows', async ({
  page,
}) => {
  await mockCatalogApi(page)

  await page.goto('/categories')
  await page.getByRole('button', { name: 'Добавить категорию' }).click()
  let dialog = page.getByRole('dialog', { name: 'Новая категория' })
  await expect(
    dialog.getByRole('button', { name: 'Родительская категория' }),
  ).toContainText('Без родителя')
  await dialog.getByRole('button', { name: 'Закрыть окно категории' }).click()
  await page
    .getByRole('button', {
      name: 'Настроить характеристики категории Керамогранит',
    })
    .click()
  dialog = page.getByRole('dialog', { name: 'Характеристики: Керамогранит' })
  await expect(
    dialog.getByRole('heading', { name: 'Размеры', exact: true }),
  ).toBeVisible()
  await expect(
    dialog.getByText('/width · Десятичное число', { exact: true }),
  ).toBeVisible()
  await expect(
    dialog.getByText('/width · decimal', { exact: true }),
  ).toHaveCount(0)
  await dialog
    .getByRole('button', { name: 'Закрыть окно характеристик категории' })
    .click()

  await page.goto('/brands')
  await page.getByRole('button', { name: 'Добавить бренд' }).click()
  dialog = page.getByRole('dialog', { name: 'Новый бренд' })
  await dialog.getByLabel('Страна происхождения').click()
  await expect(page.getByLabel('Поиск: Страна происхождения')).toBeFocused()
  await page.getByLabel('Поиск: Страна происхождения').fill('Россия')
  await page.getByRole('button', { name: 'Россия', exact: true }).click()
  await expect(dialog.getByLabel('Страна происхождения')).toContainText(
    'Россия',
  )

  await page.goto('/attribute-groups')
  await page.getByRole('button', { name: 'Создать', exact: true }).click()
  await expect(
    page.getByRole('dialog', { name: 'Новая группа характеристик' }),
  ).toBeVisible()

  await page.goto('/attributes')
  await page
    .getByRole('button', { name: 'Добавить характеристику', exact: true })
    .click()
  dialog = page.getByRole('dialog', { name: 'Новая характеристика' })
  await dialog.getByLabel('Группа характеристики').click()
  await page
    .getByRole('group', { name: 'Группа характеристики: варианты' })
    .getByRole('button', { name: 'Размеры', exact: true })
    .click()
  await dialog.getByLabel('Тип характеристики').click()
  await page
    .getByRole('group', { name: 'Тип характеристики: варианты' })
    .getByRole('button', { name: 'Список', exact: true })
    .click()
  await expect(dialog.getByRole('heading', { name: 'Варианты' })).toBeVisible()
  const dialogA11y = await new AxeBuilder({ page })
    .include('[role="dialog"]')
    .analyze()
  expect(
    dialogA11y.violations.filter((violation) =>
      ['serious', 'critical'].includes(violation.impact ?? ''),
    ),
  ).toEqual([])
})

test('catalog exposes loading, error, and empty states', async ({
  page,
  browserIssueGuard,
}) => {
  browserIssueGuard.allowApiError(500, '/api/v1/admin/brands')
  const deferredRequests = createDeferredApiRequests()
  const productsRequest = deferredRequests.defer('/admin/products')
  await mockCatalogApi(page, { deferredRequests })
  await page.goto('/products')
  await productsRequest.requested
  await expect(
    page.getByRole('status').filter({ hasText: 'Загрузка товаров' }),
  ).toBeVisible()
  await expect(page.getByText('Товары не найдены.')).toBeHidden()
  productsRequest.release()
  await expect(
    page.getByRole('status').filter({ hasText: 'Загрузка товаров' }),
  ).toBeHidden()
  await expect(page.getByText('Монте Тиберио', { exact: true })).toBeVisible()

  const emptyPage = await page.context().newPage()
  await mockCatalogApi(emptyPage, { emptyPath: '/admin/products' })
  await emptyPage.goto('/products')
  await expect(
    emptyPage
      .locator('div[role="status"]')
      .filter({ hasText: 'Товары не найдены.' }),
  ).toBeVisible()
  await expect(emptyPage.getByRole('alert')).toHaveCount(0)
  await emptyPage.close()

  const errorPage = await page.context().newPage()
  await mockCatalogApi(errorPage, { errorPath: '/admin/brands' })
  await errorPage.goto('/brands')
  await expect(errorPage.getByRole('alert')).toContainText(
    'Тестовая ошибка каталога',
  )
  await errorPage.close()
})
