import AxeBuilder from './approvedAccessibility'
import { expect, test, type Page } from './fixtures'
import type { ContentPage } from '../src/features/pages/types/page.types'
import { blankBlockData } from '../src/features/pages/validation/blocks'

async function fixture(
  page: Page,
  permissions = ['content.manage', 'media.manage'],
) {
  const timestamp = '2026-09-30T10:00:00Z'
  let stored: ContentPage = {
    id: 7,
    title: 'О компании — материалы и решения для интерьера',
    slug: 'company',
    body: '',
    blocks: [
      {
        id: 'intro',
        type: 'text',
        enabled: true,
        data: { title: 'История', body: 'Исходный текст' },
      },
    ],
    is_published: true,
    has_unpublished_changes: false,
    published_at: timestamp,
    created_at: timestamp,
    updated_at: timestamp,
  }
  let published = JSON.stringify(stored.blocks)
  let failSave = false
  let failUpload = true
  let mediaReads = 0
  const writes: unknown[] = []
  let releaseUpload: (() => void) | undefined
  const media = {
    id: 5,
    kind: 'image',
    title: 'Керамическая плитка',
    alt: 'Образцы плитки',
    url: '/fixture-media.svg',
    thumbnail_url: null,
    mime_type: 'image/webp',
    size: 1024,
    width: 320,
    height: 180,
    created_at: timestamp,
    updated_at: timestamp,
  }
  await page.route('**/fixture-media.svg', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#c3b79c"/></svg>',
    }),
  )
  await page.route('**/sanctum/csrf-cookie', (route) =>
    route.fulfill({ status: 204 }),
  )
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '')
    const method = route.request().method()
    if (path === '/admin/auth/me')
      return route.fulfill({
        json: {
          data: {
            id: 1,
            name: 'Редактор',
            email: 'editor@example.test',
            status: 'active',
            permissions,
          },
        },
      })
    if (path === '/admin/pages' && method === 'GET')
      return route.fulfill({
        json: {
          data: [stored],
          meta: { current_page: 1, last_page: 2, per_page: 25, total: 26 },
        },
      })
    if (path === '/admin/pages/7' && method === 'GET')
      return route.fulfill({ json: { data: stored } })
    if (path === '/admin/sliders' && method === 'GET')
      return route.fulfill({
        json: {
          data: [],
          meta: { current_page: 1, last_page: 1, per_page: 25, total: 0 },
        },
      })
    if (path === '/admin/pages/7' && method === 'PATCH') {
      if (failSave) {
        failSave = false
        return route.fulfill({
          status: 422,
          json: { error: { message: 'Проверьте настройки блока.' } },
        })
      }
      const payload = route.request().postDataJSON()
      writes.push(payload)
      stored = { ...stored, ...payload, has_unpublished_changes: true }
      return route.fulfill({ json: { data: stored } })
    }
    if (path === '/admin/pages/7/publish') {
      published = JSON.stringify(stored.blocks)
      stored = { ...stored, has_unpublished_changes: false }
      return route.fulfill({ json: { data: stored } })
    }
    if (path === `/admin/media/${media.id}` && method === 'GET') {
      mediaReads++
      return route.fulfill({ json: { data: media } })
    }
    if (path === '/admin/media' && method === 'GET') {
      return route.fulfill({
        json: {
          data: [media],
          meta: { current_page: 1, last_page: 1, per_page: 25, total: 1 },
        },
      })
    }
    if (path === '/admin/media' && method === 'POST') {
      if (failUpload) {
        failUpload = false
        return route.fulfill({
          status: 422,
          json: {
            error: { message: 'Не удалось загрузить файл. Повторите попытку.' },
          },
        })
      }
      await new Promise<void>((resolve) => {
        releaseUpload = resolve
      })
      return route.fulfill({
        status: 201,
        json: { data: { ...media, id: 9, title: 'Новое фото' } },
      })
    }
    return route.fulfill({
      status: 404,
      json: { error: { message: 'Неизвестный endpoint' } },
    })
  })
  return {
    writes,
    failNextSave: () => {
      failSave = true
    },
    published: () => published,
    stored: () => stored,
    mediaReads: () => mediaReads,
    release: () => releaseUpload?.(),
  }
}

test('a content manager adds and reorders existing products without copying data', async ({
  page,
}) => {
  const state = await fixture(page, ['content.manage'])
  const products = Array.from({ length: 10 }, (_, index) => ({
    id: index + 10,
    name: `Плитка ${index + 1}`,
    sku: `TILE-${index + 1}`,
    price: '1250.00',
    unit: 'square_meter',
    image_url: '/fixture-media.svg',
    image_alt: 'Плитка в интерьере',
  }))
  const savedIdsLookups: number[][] = []
  await page.route(
    '**/api/v1/admin/content/catalog-products**',
    async (route) => {
      const url = new URL(route.request().url())
      expect(route.request().method()).toBe('GET')
      const ids = url.searchParams.getAll('ids[]').map(Number)
      if (ids.length) savedIdsLookups.push(ids)
      else {
        expect(url.searchParams.get('search')).toBe('Плитка')
      }
      const data = ids.length
        ? products.filter((p) => ids.includes(p.id))
        : products
      return route.fulfill({
        json: {
          data,
          meta: {
            current_page: 1,
            last_page: 1,
            per_page: ids.length ? 100 : 10,
            total: data.length,
          },
        },
      })
    },
  )

  await page.goto('/content?page=7')
  await page
    .getByRole('button', { name: 'Тип нового блока', exact: true })
    .click()
  await page.getByRole('button', { name: 'Каталог', exact: true }).click()
  await page.getByRole('button', { name: 'Добавить блок', exact: true }).click()
  await page.getByLabel('Заголовок блока').fill('Летняя подборка')
  await page.getByRole('button', { name: 'Добавить вкладку' }).click()
  await expect(page.getByLabel('Название вкладки')).toBeFocused()
  await page.getByLabel('Название вкладки').fill('Для кухни')
  await page
    .getByRole('button', { name: 'Выбрать товары', exact: true })
    .click()
  const picker = page.getByRole('dialog', { name: 'Выбрать товары' })
  const search = picker.getByLabel('Название, артикул или SKU')
  const selection = picker.getByRole('region', { name: 'Уже в подборке' })
  const results = picker.getByRole('region', { name: 'Результаты поиска' })
  await expect(search).toBeFocused()
  await expect(selection).toContainText('В этой вкладке пока нет товаров.')
  await expect(selection).toContainText('0 из 9')
  await search.fill('Плитка')
  await picker.getByRole('button', { name: 'Найти' }).click()
  await page.setViewportSize({ width: 320, height: 720 })
  await expect(
    picker.getByRole('button', { name: 'Добавить товар «Плитка 10»' }),
  ).toBeVisible()
  await expect(picker.getByRole('button', { name: 'Готово' })).toBeInViewport()
  for (let i = 1; i <= 9; i++) {
    const button = picker.getByRole('button', {
      name: `Добавить товар «Плитка ${i}»`,
      exact: true,
    })
    await button.click()
    const result = results.getByRole('listitem').filter({
      has: page.getByText(`TILE-${i}`, { exact: true }),
    })
    await expect(result.getByText('Добавлен', { exact: true })).toBeVisible()
    await expect(result.getByRole('button')).toHaveCount(0)
    await expect(selection.getByRole('listitem').nth(i - 1)).toContainText(
      `Плитка ${i}`,
    )
    await expect(selection).toContainText(`${i} из 9`)
  }
  await expect(
    picker.getByRole('button', { name: 'Добавить товар «Плитка 10»' }),
  ).toBeDisabled()
  await expect(picker.getByRole('button', { name: 'Готово' })).toBeFocused()
  await picker.getByRole('button', { name: 'Готово' }).click()
  await expect(page.getByLabel('Название вкладки')).toBeFocused()
  await expect(
    page.getByRole('heading', { name: 'Товары вкладки (9 из 9)' }),
  ).toBeVisible()
  await expect(
    page.getByRole('textbox', { name: /^Название товара/ }),
  ).toHaveCount(0)
  await expect(page.getByLabel('Цена для витрины')).toHaveCount(0)
  await page.getByRole('button', { name: 'Переместить товар 2 выше' }).click()

  await page.getByRole('button', { name: 'Добавить вкладку' }).click()
  await page.getByLabel('Название вкладки').fill('Для ванной')
  await page
    .getByRole('button', { name: 'Выбрать товары', exact: true })
    .click()
  await picker.getByLabel('Название, артикул или SKU').fill('Плитка')
  await picker.getByRole('button', { name: 'Найти' }).click()
  await picker
    .getByRole('button', { name: 'Добавить товар «Плитка 10»' })
    .click()
  await expect(
    picker.getByRole('status').filter({ hasText: 'Добавлен товар' }),
  ).toContainText('Плитка 10')
  await picker.getByRole('button', { name: 'Готово' }).click()
  const tabs = page.getByRole('tablist', { name: 'Вкладки мини-каталога' })
  await tabs.getByRole('tab', { name: 'Для ванной' }).focus()
  await page.keyboard.press('ArrowLeft')
  await expect(tabs.getByRole('tab', { name: 'Для кухни' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await expect(
    page
      .getByRole('tabpanel', { name: 'Для кухни' })
      .getByRole('listitem')
      .first(),
  ).toContainText('Плитка 2')

  const save = page.getByRole('button', {
    name: 'Сохранить черновик блоков',
    exact: true,
  })
  await save.click()
  await expect.poll(() => state.writes.length).toBe(1)
  const block = state.stored().blocks?.find(({ type }) => type === 'catalog')
  if (block?.type !== 'catalog') throw new Error('Мини-каталог не сохранён')
  expect(block.data.tabs?.map((tab) => tab.items.length)).toEqual([9, 1])
  expect(block.data.tabs?.[0]?.items).toEqual(
    [11, 10, 12, 13, 14, 15, 16, 17, 18].map((id) => ({
      id: expect.any(String),
      product_id: id,
    })),
  )
  expect(block.data.tabs?.[1]?.items).toEqual([
    { id: expect.any(String), product_id: 19 },
  ])
  expect(state.published()).not.toContain('Летняя подборка')
  await page
    .getByRole('button', { name: 'Опубликовать блоки страницы', exact: true })
    .click()
  await expect.poll(state.published).toContain('Летняя подборка')
  products[0]!.name = 'Изменённый исходный товар'
  await page.reload()
  await expect(
    page
      .getByRole('tabpanel', { name: 'Для кухни' })
      .getByText('Изменённый исходный товар'),
  ).toBeVisible()
  expect(savedIdsLookups).toEqual([products.map(({ id }) => id)])
  await page.getByRole('tab', { name: 'Для ванной' }).click()
  const openPicker = page.getByRole('button', {
    name: 'Выбрать товары',
    exact: true,
  })
  await openPicker.click()
  await expect(selection.getByRole('listitem')).toHaveCount(1)
  await expect(selection.getByRole('listitem')).toContainText('Плитка 10')
  await expect(selection.getByRole('listitem')).toContainText('TILE-10')
  await expect(selection.getByRole('listitem').locator('img')).toHaveAttribute(
    'src',
    '/fixture-media.svg',
  )
  await search.fill('Плитка')
  await search.press('Enter')
  await expect(results.getByText('Добавлен', { exact: true })).toHaveCount(1)
  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)
    expect(
      await picker.evaluate((panel) => panel.scrollWidth),
    ).toBeLessThanOrEqual(await picker.evaluate((panel) => panel.clientWidth))
    await expect(
      picker.getByRole('button', { name: 'Готово' }),
    ).toBeInViewport()
  }
  expect(
    (await new AxeBuilder({ page }).include('[role="dialog"]').analyze())
      .violations,
  ).toEqual([])
  await page.keyboard.press('Escape')
  await expect(picker).toBeHidden()
  await expect(openPicker).toBeFocused()
  await openPicker.click()
  await page.mouse.click(6, 6)
  await expect(picker).toBeHidden()
  await expect(openPicker).toBeFocused()
})

test('a content manager can replace a legacy card and see unavailable products', async ({
  page,
}) => {
  const state = await fixture(page, ['content.manage'])
  const displayCard = {
    id: '90d5db40-02d7-4e8c-a05c-82ca9e26475c',
    name: 'Плитка для фартука',
    price: '1 100 ₽ за м²',
    image_url: '/fixture-media.svg',
    image_media_id: null,
    image_alt: 'Настроенная фотография',
  }
  state.stored().blocks = [
    {
      id: 'catalog-legacy',
      type: 'catalog',
      enabled: true,
      data: {
        title: 'Летняя подборка',
        description: '',
        tabs: [
          {
            id: '53fb1496-dced-4f69-90d7-2b321884ed3e',
            title: 'Для кухни',
            items: [
              displayCard,
              { id: '90d5db40-02d7-4e8c-a05c-82ca9e26475d', product_id: 99 },
            ],
          },
        ],
      },
    },
  ]
  await page.route('**/api/v1/admin/content/catalog-products**', (route) => {
    expect(route.request().method()).toBe('GET')
    const url = new URL(route.request().url())
    if (url.searchParams.has('ids[]')) {
      return route.fulfill({
        json: {
          data: [],
          meta: { current_page: 1, last_page: 1, per_page: 100, total: 0 },
        },
      })
    }
    return route.fulfill({
      json: {
        data: [
          {
            id: 22,
            name: 'Товар из каталога',
            sku: 'TILE-22',
            price: '2400.00',
            unit: 'square_meter',
            image_url: null,
            image_alt: 'Фото товара из каталога',
          },
        ],
        meta: { current_page: 1, last_page: 1, per_page: 10, total: 1 },
      },
    })
  })

  await page.goto('/content?page=7&block=catalog-legacy')
  await expect(page.getByText('Товар недоступен на витрине')).toBeVisible()
  await page
    .getByRole('listitem')
    .filter({ hasText: 'Плитка для фартука' })
    .getByRole('button', { name: 'Выбрать товар', exact: true })
    .click()
  const picker = page.getByRole('dialog', { name: 'Выбрать товар' })
  const selection = picker.getByRole('region', { name: 'Уже в подборке' })
  await expect(selection).toContainText('Плитка для фартука')
  await expect(selection).toContainText('Карточка без привязки')
  await expect(selection).toContainText('Товар № 99')
  await expect(selection).toContainText('Товар недоступен на витрине')
  await picker.getByLabel('Название, артикул или SKU').fill('TILE-22')
  await picker.getByRole('button', { name: 'Найти' }).click()
  await picker
    .getByRole('button', { name: 'Выбрать товар «Товар из каталога»' })
    .click()
  await expect(picker).toBeHidden()
  await expect(
    page.getByRole('listitem').filter({ hasText: 'Товар из каталога' }),
  ).toBeFocused()
  await page
    .getByRole('button', { name: 'Сохранить черновик блоков', exact: true })
    .click()
  await expect.poll(() => state.writes.length).toBe(1)
  const block = state.stored().blocks?.[0]
  if (block?.type !== 'catalog') throw new Error('Мини-каталог не сохранён')
  expect(block.data.tabs?.[0]?.items).toEqual([
    { id: displayCard.id, product_id: 22 },
    { id: '90d5db40-02d7-4e8c-a05c-82ca9e26475d', product_id: 99 },
  ])
})

test('home blocks with nullable image URLs remain editable across repeated switches and reloads', async ({
  page,
}) => {
  const state = await fixture(page)
  const data = blankBlockData()
  state.stored().slug = 'home'
  state.stored().title = 'Главная'
  data.categories.items[0] = {
    id: 'tile',
    name: 'Керамическая плитка',
    short_description: 'Для интерьера',
    description: 'Материалы для стен и пола',
    image_url: null,
    image_media_id: 5,
    image_alt: 'Образцы плитки',
  }
  data.about.image_url = null
  state.stored().blocks = [
    { id: 'promo', type: 'promo', enabled: true, data: data.promo },
    {
      id: 'categories',
      type: 'categories',
      enabled: true,
      data: data.categories,
    },
    { id: 'about', type: 'about', enabled: true, data: data.about },
    { id: 'materials', type: 'materials', enabled: true, data: data.materials },
    { id: 'marquee', type: 'marquee', enabled: true, data: data.marquee },
    { id: 'guide', type: 'guide', enabled: true, data: data.guide },
  ]
  await page.route('**/api/v1/admin/home-page', (route) =>
    route.fulfill({ json: { data: { page_id: 7 } } }),
  )
  // This test verifies the Admin editor; Nuxt rendering has its own preview suite.
  await page.route('http://localhost:3000/preview/home', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<html lang="ru"></html>',
    }),
  )
  await page.route('**/images/company.webp', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#c3b79c"/></svg>',
    }),
  )
  await page.goto('/content?page=home&block=promo')
  const select = async (name: string) =>
    page.getByRole('button', { name, exact: true }).click()
  const save = page.getByRole('button', {
    name: 'Сохранить черновик блоков',
    exact: true,
  })
  const categories = page.getByRole('region', {
    name: 'Настройки: Сетка баннеров',
  })
  const about = page.getByRole('region', { name: 'Настройки: О проекте' })
  await select('2. Сетка баннеров')
  await expect(categories).toBeVisible()
  await expect(save).toBeDisabled()
  await categories.getByLabel('Название', { exact: true }).fill('Новая плитка')
  await select('3. О проекте')
  await about
    .getByRole('textbox', { name: /^Заголовок/ })
    .fill('О нашей компании')
  await about.getByText('Исходный адрес изображения', { exact: true }).click()
  const url = about.getByRole('textbox', {
    name: 'Локальное изображение',
    exact: true,
  })
  await expect(url).toHaveValue('')
  await url.fill('/images/company.webp')
  for (let pass = 0; pass < 2; pass++) {
    for (const name of [
      '4. Меню баннеров',
      '5. Бегущая строка',
      '6. Советы',
      '1. Промо',
      '2. Сетка баннеров',
      '3. О проекте',
    ])
      await select(name)
    await expect(
      about.getByRole('textbox', { name: /^Заголовок/ }),
    ).toHaveValue('О нашей компании')
  }
  await select('2. Сетка баннеров')
  await expect(categories.getByLabel('Название', { exact: true })).toHaveValue(
    'Новая плитка',
  )
  await save.click()
  await expect(save).toBeDisabled()
  expect(state.stored().blocks).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        type: 'categories',
        data: expect.objectContaining({
          items: [
            expect.objectContaining({ name: 'Новая плитка', image_url: null }),
          ],
        }),
      }),
      expect.objectContaining({
        type: 'about',
        data: expect.objectContaining({
          title: 'О нашей компании',
          image_url: '/images/company.webp',
        }),
      }),
    ]),
  )
  await page.reload()
  await expect(categories.getByLabel('Название', { exact: true })).toHaveValue(
    'Новая плитка',
  )
  await expect(save).toBeDisabled()
  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(categories).toBeVisible()
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true)
    await page.screenshot({
      path: test.info().outputPath(`nullable-home-blocks-${width}.png`),
      fullPage: true,
      animations: 'disabled',
    })
  }
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
})

test('typed blocks preserve edits, order, state and publication; upload retries in place', async ({
  page,
  browserIssueGuard,
}) => {
  const state = await fixture(page)
  browserIssueGuard.allowApiError(422, '/api/v1/admin/pages/7')
  browserIssueGuard.allowApiError(422, '/api/v1/admin/media')
  await page.goto('/content?page=7')
  await expect(
    page.getByRole('button', { name: 'Следующая страница', exact: true }),
  ).toBeEnabled()
  await page
    .getByRole('textbox', { name: /^Текст блока/ })
    .fill('Изменённая история компании')
  const firstPublished = state.published()
  await expect(
    page.getByRole('button', { name: 'Следующая страница', exact: true }),
  ).toBeDisabled()
  await expect(
    page.getByRole('button', {
      name: 'Опубликовать блоки страницы',
      exact: true,
    }),
  ).toBeDisabled()
  page.once('dialog', (dialog) => dialog.dismiss())
  await page
    .getByRole('link', { name: 'Главная', exact: false })
    .filter({ hasText: '/' })
    .last()
    .click()
  await expect(page).toHaveURL(/page=7/)
  await page
    .getByRole('button', { name: 'Тип нового блока', exact: true })
    .click()
  await page.getByRole('button', { name: 'О проекте', exact: true }).click()
  await page.getByRole('button', { name: 'Добавить блок', exact: true }).click()
  await expect(page).toHaveURL(/block=about-/)
  await page
    .getByRole('textbox', { name: /^Заголовок/ })
    .fill(
      'Керамические материалы для сложных архитектурных решений и современных интерьеров',
    )
  await page.getByLabel('Подпись над заголовком').fill('О компании')
  await page
    .getByRole('textbox', { name: 'Текст', exact: true })
    .fill('История и материалы')
  await page
    .getByLabel('Описание изображения для доступности')
    .fill('Образцы керамики')
  await page.getByLabel('Текст ссылки').fill('Каталог')
  await page
    .getByRole('textbox', { name: 'Ссылка', exact: true })
    .fill('/catalog')
  await page.getByLabel('Загрузить файл — Изображение блока').setInputFiles({
    name: 'tile.webp',
    mimeType: 'image/webp',
    buffer: Buffer.from('synthetic fixture'),
  })
  await expect(
    page.getByRole('button', {
      name: 'Сохранить черновик блоков',
      exact: true,
    }),
  ).toBeDisabled()
  await page
    .getByLabel('Описание загружаемого изображения')
    .fill('Новое изображение керамики')
  await page
    .getByRole('button', { name: 'Загрузить и выбрать', exact: true })
    .click()
  await expect(page.getByRole('alert')).toHaveText(
    'Не удалось загрузить файл. Повторите попытку.',
  )
  await page
    .getByRole('button', { name: 'Загрузить и выбрать', exact: true })
    .click()
  await expect(
    page.getByRole('button', { name: 'Загрузить и выбрать', exact: true }),
  ).toBeDisabled()
  await page
    .getByRole('link', { name: 'Главная', exact: false })
    .filter({ hasText: '/' })
    .last()
    .click()
  await expect(page).toHaveURL(/page=7/)
  state.release()
  await expect(
    page.getByText(
      'Файл загружен и выбран. Сохраните черновик, чтобы закрепить выбор.',
    ),
  ).toBeVisible()
  await expect(page.getByRole('img', { name: 'Образцы плитки' })).toBeVisible()
  await page
    .getByRole('button', { name: 'Поднять блок 2', exact: true })
    .click()
  await page
    .getByRole('checkbox', { name: 'Показывать блок на сайте', exact: true })
    .focus()
  await page
    .getByRole('checkbox', { name: 'Показывать блок на сайте', exact: true })
    .press('Space')
  state.failNextSave()
  await page
    .getByRole('button', { name: 'Сохранить черновик блоков', exact: true })
    .click()
  await expect(page.getByRole('alert')).toHaveText('Проверьте настройки блока.')
  await expect(page.getByRole('textbox', { name: /^Заголовок/ })).toHaveValue(
    'Керамические материалы для сложных архитектурных решений и современных интерьеров',
  )
  await page
    .getByRole('button', { name: 'Сохранить черновик блоков', exact: true })
    .click()
  await expect(
    page.getByText(
      'Черновик блоков сохранён. Для обновления сайта опубликуйте страницу.',
    ),
  ).toBeVisible()
  expect(state.published()).toBe(firstPublished)
  expect(state.stored().blocks?.map((block) => block.type)).toEqual([
    'about',
    'text',
  ])
  expect(state.stored().blocks?.[0]?.enabled).toBe(false)
  expect(state.stored().blocks?.[0]?.data).toMatchObject({
    image_media_id: 9,
    description: 'История и материалы',
  })
  expect(state.stored().blocks?.[1]?.data).toMatchObject({
    body: 'Изменённая история компании',
  })
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      ),
      `overflow ${width}`,
    ).toBe(false)
    await page.screenshot({
      path: test.info().outputPath(`blocks-${width}.png`),
      fullPage: true,
      animations: 'disabled',
    })
  }
  await page
    .getByRole('button', { name: 'Опубликовать блоки страницы', exact: true })
    .click()
  await expect(
    page.getByText('Сохранённый черновик опубликован.', { exact: true }),
  ).toBeVisible()
  expect(state.published()).toBe(JSON.stringify(state.stored().blocks))
  await page
    .getByRole('button', { name: 'Удалить блок 1', exact: true })
    .click()
  const deletion = page.getByRole('dialog', { name: 'Удалить блок?' })
  await expect(deletion).toBeVisible()
  expect(await deletion.locator('..').boundingBox()).toEqual({
    x: 0,
    y: 0,
    width: 1280,
    height: 900,
  })
  await page.screenshot({
    path: test.info().outputPath('block-delete-dialog.png'),
  })
  await page.keyboard.press('Escape')
  await expect(deletion).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Удалить блок 1', exact: true }),
  ).toBeFocused()
  await page
    .getByRole('button', { name: 'Удалить блок 1', exact: true })
    .click()
  await page
    .getByRole('dialog', { name: 'Удалить блок?' })
    .getByRole('button', { name: 'Удалить', exact: true })
    .click()
  await expect(
    page.getByRole('region', { name: 'Настройки: Текст' }),
  ).toBeVisible()
  await expect(page.getByRole('textbox', { name: /^Текст блока/ })).toHaveText(
    'Изменённая история компании',
  )
})

test('content-only editor hides media management and preserves selected resource', async ({
  page,
}) => {
  const state = await fixture(page, ['content.manage'])
  state.stored().blocks = [
    {
      id: 'about',
      type: 'about',
      enabled: true,
      data: {
        eyebrow: 'О нас',
        title: 'Компания',
        description: 'Описание',
        image_url: '',
        image_media_id: 5,
        image_alt: 'Керамика',
        link_label: 'Каталог',
        link_url: '/catalog',
      },
    },
  ]
  await page.goto('/content?page=7')
  await expect(
    page
      .getByRole('region', { name: 'Настройки: О проекте' })
      .getByText(
        'Выбор и загрузка доступны сотруднику с правом управления медиа.',
        { exact: false },
      ),
  ).toBeVisible()
  await expect(page.getByRole('img', { name: 'Образцы плитки' })).toBeVisible()
  expect(state.mediaReads()).toBe(1)
  await expect(page.locator('input[type=file]')).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Изображение блока', exact: true }),
  ).toHaveCount(0)
  await page.getByRole('textbox', { name: /^Заголовок/ }).fill('Новое название')
  await page
    .getByRole('button', { name: 'Сохранить черновик блоков', exact: true })
    .click()
  await expect(
    page.getByText(
      'Черновик блоков сохранён. Для обновления сайта опубликуйте страницу.',
    ),
  ).toBeVisible()
  expect(state.stored().blocks?.[0]?.data).toMatchObject({ image_media_id: 5 })
})

for (const type of ['categories', 'materials'] as const)
  test(`banner code edits and reordering preserve the selected upload file (${type})`, async ({
    page,
  }) => {
    const state = await fixture(page)
    const categories = blankBlockData()[type]
    categories.items = [{ ...blankBlockData().categories.items[0]! }]
    categories.items[0]!.id = 'tile'
    categories.items[0]!.name = 'Плитка'
    categories.items.push({
      ...categories.items[0]!,
      id: 'mosaic',
      name: 'Мозаика',
    })
    state.stored().blocks = [
      { id: type, type, enabled: true, data: categories },
    ]
    await page.goto('/content?page=7')
    await page
      .getByLabel('Загрузить файл — Изображение баннера 1')
      .setInputFiles({
        name: 'selected.webp',
        mimeType: 'image/webp',
        buffer: Buffer.from('fixture'),
      })
    const code = page.getByRole('textbox', { name: /^Код баннера/ }).first()
    await code.fill('new-tile')
    await expect(
      page.getByRole('textbox', { name: /^Название файла/ }),
    ).toHaveValue('selected')
    await page
      .getByRole('button', { name: 'Опустить баннер 1', exact: true })
      .click()
    await expect(
      page.getByRole('textbox', { name: /^Название файла/ }),
    ).toHaveValue('selected')
    expect(
      await page
        .getByLabel('Загрузить файл — Изображение баннера 2')
        .evaluate((element: HTMLInputElement) => element.files?.[0]?.name),
    ).toBe('selected.webp')
    await expect(
      page.getByRole('button', {
        name: 'Сохранить черновик блоков',
        exact: true,
      }),
    ).toBeDisabled()
    await page
      .getByRole('button', { name: 'Отменить выбор файла', exact: true })
      .click()
    await expect(
      page.getByRole('button', {
        name: 'Сохранить черновик блоков',
        exact: true,
      }),
    ).toBeEnabled()
  })

test('banner grid and menu save, publish and reload independent content', async ({
  page,
}) => {
  const state = await fixture(page)
  const data = blankBlockData()
  const item = {
    id: 'shared-code',
    name: 'Баннер сетки',
    short_description: 'Краткое описание',
    description: 'Подробное описание',
    image_url: null,
    image_media_id: null,
    image_alt: 'Описание изображения',
  }
  data.categories.items = [{ ...item }]
  data.materials.items = [{ ...item, name: 'Баннер меню' }]
  state.stored().title = 'Главная'
  state.stored().slug = 'home'
  state.stored().blocks = [
    {
      id: 'categories',
      type: 'categories',
      enabled: true,
      data: data.categories,
    },
    { id: 'materials', type: 'materials', enabled: true, data: data.materials },
  ]
  await page.route('**/api/v1/admin/home-page', (route) =>
    route.fulfill({ json: { data: { page_id: 7 } } }),
  )
  await page.route('http://localhost:3000/preview/home', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<html lang="ru"></html>',
    }),
  )
  await page.goto('/content?page=home&block=categories')
  const grid = page.getByRole('region', { name: 'Настройки: Сетка баннеров' })
  const menu = page.getByRole('region', { name: 'Настройки: Меню баннеров' })
  const selectGrid = () =>
    page.getByRole('button', { name: '1. Сетка баннеров', exact: true }).click()
  const selectMenu = () =>
    page.getByRole('button', { name: '2. Меню баннеров', exact: true }).click()
  await grid
    .getByRole('textbox', { name: /^Название(?: |$)/ })
    .fill('Изменённая сетка')
  await grid
    .getByRole('textbox', { name: /^Ссылка баннера/ })
    .fill('/catalog?from=grid')
  await selectMenu()
  await expect(
    menu.getByRole('textbox', { name: /^Ссылка баннера/ }),
  ).toHaveCount(1)
  await expect(
    menu.getByRole('textbox', { name: /^Название(?: |$)/ }),
  ).toHaveValue('Баннер меню')
  await menu
    .getByRole('textbox', { name: /^Название(?: |$)/ })
    .fill('Независимое меню')
  await selectGrid()
  await expect(
    grid.getByRole('textbox', { name: /^Название(?: |$)/ }),
  ).toHaveValue('Изменённая сетка')
  const previousPublished = state.published()
  await page
    .getByRole('button', { name: 'Сохранить черновик блоков', exact: true })
    .click()
  await expect(
    page.getByText(
      'Черновик блоков сохранён. Для обновления сайта опубликуйте страницу.',
    ),
  ).toBeVisible()
  expect(state.published()).toBe(previousPublished)
  await page.reload()
  await expect(
    grid.getByRole('textbox', { name: /^Ссылка баннера/ }),
  ).toHaveValue('/catalog?from=grid')
  await expect(
    grid.getByRole('textbox', { name: /^Название(?: |$)/ }),
  ).toHaveValue('Изменённая сетка')
  await selectMenu()
  await expect(
    menu.getByRole('textbox', { name: /^Название(?: |$)/ }),
  ).toHaveValue('Независимое меню')
  await page
    .getByRole('button', { name: 'Опубликовать блоки страницы', exact: true })
    .click()
  await expect.poll(() => state.published()).toContain('Независимое меню')
  expect(state.published()).toContain('Изменённая сетка')
  expect(state.published()).toContain('/catalog?from=grid')
  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    for (const [name, select, region] of [
      ['grid', selectGrid, grid],
      ['menu', selectMenu, menu],
    ] as const) {
      await select()
      await expect(region).toBeVisible()
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth,
        ),
      ).toBe(true)
      await page.screenshot({
        path: test.info().outputPath(`banner-${name}-${width}.png`),
        fullPage: true,
        animations: 'disabled',
      })
    }
  }
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  // Unlike the grid, a menu may be intentionally empty and stays independent.
  await menu
    .getByRole('button', { name: 'Удалить баннер 1', exact: true })
    .click()
  await expect(menu.getByRole('status')).toContainText('Баннеров пока нет')
  await selectGrid()
  await expect(
    grid.getByRole('textbox', { name: /^Название(?: |$)/ }),
  ).toHaveValue('Изменённая сетка')
})

test('menu notes and links save separately for each banner without editing the legacy shared note', async ({
  page,
}) => {
  const state = await fixture(page)
  const data = blankBlockData()
  const menuData = data.materials
  menuData.note = 'Прежнее общее примечание'
  menuData.items = [
    {
      ...data.categories.items[0]!,
      id: 'first',
      name: 'Первый баннер',
      note: 'Первое примечание',
      link_url: '/catalog/first',
    },
    {
      ...data.categories.items[0]!,
      id: 'second',
      name: 'Второй баннер',
      note: 'Второе примечание',
      link_url: '/catalog/second',
    },
  ]
  state.stored().blocks = [
    { id: 'menu', type: 'materials', enabled: true, data: menuData },
  ]
  await page.goto('/content?page=7&block=menu')
  const menu = page.getByRole('region', { name: 'Настройки: Меню баннеров' })
  const notes = menu.getByRole('textbox', {
    name: 'Примечание под баннером',
    exact: true,
  })
  const links = menu.getByRole('textbox', { name: /^Ссылка баннера/ })
  await expect(notes).toHaveCount(2)
  await expect(notes.nth(0)).toHaveValue('Первое примечание')
  await expect(notes.nth(1)).toHaveValue('Второе примечание')
  await notes.nth(0).fill('Индивидуальное первое примечание')
  await notes.nth(1).fill('')
  await links.nth(0).fill('/catalog?from=menu-first')
  await links.nth(1).fill('https://example.test/menu-second')
  await page
    .getByRole('button', { name: 'Сохранить черновик блоков', exact: true })
    .click()
  await expect(
    page.getByText(
      'Черновик блоков сохранён. Для обновления сайта опубликуйте страницу.',
    ),
  ).toBeVisible()
  await page.reload()
  await expect(notes.nth(0)).toHaveValue('Индивидуальное первое примечание')
  await expect(notes.nth(1)).toHaveValue('')
  await expect(links.nth(0)).toHaveValue('/catalog?from=menu-first')
  await expect(links.nth(1)).toHaveValue('https://example.test/menu-second')
  expect(state.stored().blocks?.[0]?.data).toMatchObject({
    note: 'Прежнее общее примечание',
  })
  await page.screenshot({
    path: test.info().outputPath('menu-individual-fields.png'),
    fullPage: true,
    animations: 'disabled',
  })
})

test('homepage block URL restores selection and preserves canonical block edits', async ({
  page,
}) => {
  const state = await fixture(page)
  state.stored().slug = 'home'
  state.stored().title = 'Главная'
  const data = blankBlockData()
  state.stored().blocks = [
    {
      id: 'promo',
      type: 'promo',
      enabled: true,
      data: { ...data.promo, title: 'Исходное промо' },
    },
    ...state.stored().blocks!,
  ]
  const home = {
    page_id: 7,
    is_published: true,
    has_unpublished_changes: false,
    published_at: null,
    hero_slider_id: null,
    hero_slides: [],
    header: {
      topbar_left: '',
      topbar_right: '',
      logo_media_id: null,
      logo_alt: '',
      logo_url: null,
      navigation: [],
    },
    footer: {
      tagline: '',
      explore_links: [],
      message: { eyebrow: '', text: '', link_label: '', link_url: '' },
      bottom_left: '',
      bottom_right: '',
    },
    marquee: data.marquee,
    categories: data.categories,
    materials: data.materials,
    about: data.about,
    guide: data.guide,
    seo: {
      title: 'Главная',
      description: '',
      og_title: '',
      og_description: '',
      og_image_url: '',
      og_image_media_id: null,
    },
  }
  await page.route('**/api/v1/admin/home-page', (route) => {
    if (route.request().method() === 'PATCH') {
      const payload = route.request().postDataJSON()
      const block = state
        .stored()
        .blocks!.find((item) => item.type === 'promo')!
      if (block.type === 'promo') block.data = payload.promo
    }
    const promo = state
      .stored()
      .blocks!.find((block) => block.type === 'promo')!.data
    return route.fulfill({ json: { data: { ...home, promo } } })
  })
  await page.goto('/content?page=home&editor=blocks&block=promo')
  await expect(
    page.getByRole('region', { name: 'Настройки: Промо' }),
  ).toBeVisible()
  await page
    .getByRole('textbox', { name: /^Заголовок/ })
    .fill('Редактированное промо')
  let dialogs = 0
  page.on('dialog', (dialog) => {
    dialogs++
    void dialog.dismiss()
  })
  await page.getByRole('button', { name: '2. Текст', exact: true }).click()
  await page.getByRole('button', { name: '1. Промо', exact: true }).click()
  expect(dialogs).toBe(0)
  await expect(page.getByRole('textbox', { name: /^Заголовок/ })).toHaveValue(
    'Редактированное промо',
  )
  await page
    .getByRole('button', { name: 'Сохранить черновик блоков', exact: true })
    .click()
  await expect(
    page.getByText(
      'Черновик блоков сохранён. Для обновления сайта опубликуйте страницу.',
    ),
  ).toBeVisible()
  await page.reload()
  await expect(
    page.getByRole('region', { name: 'Настройки: Промо' }),
  ).toBeVisible()
  await expect(page.getByRole('textbox', { name: /^Заголовок/ })).toHaveValue(
    'Редактированное промо',
  )
  await expect(
    page.getByRole('button', { name: 'Блоки и порядок', exact: true }),
  ).toHaveCount(0)
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.screenshot({
    path: test.info().outputPath('home-blocks.png'),
    fullPage: true,
    animations: 'disabled',
  })
})

test('home block and SEO files retain independent pending guards until both are discarded', async ({
  page,
}) => {
  const state = await fixture(page)
  const data = blankBlockData()
  state.stored().slug = 'home'
  state.stored().title = 'Главная'
  state.stored().blocks = [
    { id: 'about', type: 'about', enabled: true, data: data.about },
  ]
  state.stored().seo = {
    title: 'Главная',
    description: '',
    og_title: '',
    og_description: '',
    og_image_url: '',
    og_image_media_id: null,
  }
  await page.route('**/api/v1/admin/home-page', (route) =>
    route.fulfill({ json: { data: { page_id: 7 } } }),
  )
  await page.goto('/content?page=home&block=about')
  const block = page.getByRole('region', { name: 'Настройки: О проекте' })
  const seo = page.getByRole('group', { name: 'SEO страницы' })
  const selectTab = async (name: string) =>
    page.getByRole('tab', { name, exact: true }).click()
  await block
    .getByRole('textbox', { name: /^Заголовок/ })
    .fill('Новый заголовок блока')
  const save = page.getByRole('button', {
    name: 'Сохранить черновик блоков',
    exact: true,
  })
  await expect(save).toBeEnabled()
  const file = {
    name: 'preview.png',
    mimeType: 'image/png',
    buffer: Buffer.from('selected-file'),
  }
  for (const first of ['seo', 'block']) {
    await selectTab('Блоки')
    await block
      .getByLabel('Загрузить файл — Изображение блока')
      .setInputFiles(file)
    await selectTab('SEO')
    await seo
      .getByLabel('Загрузить файл — Изображение Open Graph')
      .setInputFiles(file)
    await expect(save).toBeDisabled()
    await selectTab(first === 'seo' ? 'SEO' : 'Блоки')
    await (first === 'seo' ? seo : block)
      .getByRole('button', { name: 'Отменить выбор файла', exact: true })
      .click()
    await expect(save).toBeDisabled()
    await selectTab(first === 'seo' ? 'Блоки' : 'SEO')
    await expect(
      (first === 'seo' ? block : seo).getByRole('button', {
        name: 'Отменить выбор файла',
        exact: true,
      }),
    ).toBeVisible()
    await expect(
      page.getByText('Несохранённые изменения ещё не вошли в предпросмотр.'),
    ).toBeVisible()
    await selectTab(first === 'seo' ? 'Блоки' : 'SEO')
    await (first === 'seo' ? block : seo)
      .getByRole('button', { name: 'Отменить выбор файла', exact: true })
      .click()
    await expect(save).toBeEnabled()
  }
  await page.screenshot({
    path: test.info().outputPath('home-independent-files.png'),
    fullPage: true,
  })
})

test('discarding a page releases independent block, intro and SEO files while cancelling keeps them', async ({
  page,
}) => {
  const state = await fixture(page)
  const data = blankBlockData()
  state.stored().blocks = [
    { id: 'about', type: 'about', enabled: true, data: data.about },
  ]
  const nextPage: ContentPage = {
    ...state.stored(),
    id: 8,
    title: 'Следующая страница',
    slug: 'next-page',
    blocks: [],
  }
  await page.route('**/api/v1/admin/pages', (route) =>
    route.fulfill({
      json: {
        data: [state.stored(), nextPage],
        meta: { current_page: 1, last_page: 1, per_page: 25, total: 2 },
      },
    }),
  )
  await page.goto('/content?page=7&block=about')
  const save = page.getByRole('button', {
    name: 'Сохранить черновик блоков',
    exact: true,
  })
  const tabs = page.getByRole('tablist', { name: 'Редактор страницы' })
  const file = {
    name: 'preview.png',
    mimeType: 'image/png',
    buffer: Buffer.from('synthetic-selected-file'),
  }
  const fields = [
    ['Блоки', 'Загрузить файл — Изображение блока'],
    ['Настройки', 'Загрузить файл — Изображение вступительного блока'],
    ['SEO', 'Загрузить файл — Изображение Open Graph'],
  ] as const
  for (const [tab, label] of fields) {
    await tabs.getByRole('tab', { name: tab, exact: true }).click()
    await page.getByLabel(label, { exact: true }).setInputFiles(file)
  }
  const oldInputs = await page.locator('input[type="file"]').elementHandles()
  expect(oldInputs).toHaveLength(3)
  await expect(save).toBeDisabled()
  const target = page.getByRole('link', { name: /Следующая страница/ })
  page.once('dialog', (dialog) => dialog.dismiss())
  await target.click()
  await expect(page).toHaveURL(/page=7/)
  for (const [tab, label] of fields) {
    await tabs.getByRole('tab', { name: tab, exact: true }).click()
    expect(
      await page
        .getByLabel(label, { exact: true })
        .evaluate((input: HTMLInputElement) => input.files?.[0]?.name),
    ).toBe(file.name)
    await expect(
      page.getByRole('button', { name: 'Отменить выбор файла', exact: true }),
    ).toBeVisible()
  }
  page.once('dialog', (dialog) => dialog.accept())
  await target.click()
  await expect(page).toHaveURL(/page=8/)
  await expect(
    page.getByRole('heading', { name: nextPage.title, exact: true }),
  ).toBeVisible()
  await expect(
    page.getByText('Несохранённые изменения ещё не вошли в предпросмотр.'),
  ).toHaveCount(0)
  await expect(save).toBeDisabled()
  for (const input of oldInputs)
    expect(await input.evaluate((element) => element.isConnected)).toBe(false)
  await page.getByRole('link', { name: /О компании — материалы/ }).click()
  for (const [tab, label] of fields) {
    await tabs.getByRole('tab', { name: tab, exact: true }).click()
    expect(
      await page
        .getByLabel(label, { exact: true })
        .evaluate((input: HTMLInputElement) => input.files?.length),
    ).toBe(0)
    await expect(
      page.getByRole('button', { name: 'Отменить выбор файла', exact: true }),
    ).toHaveCount(0)
  }
  expect(state.writes).toEqual([])
})

test('a content manager configures accordion sections and saves their order', async ({
  page,
}) => {
  const state = await fixture(page, ['content.manage'])
  await page.goto('/content?page=7')
  await page.getByRole('button', { name: 'Тип нового блока' }).click()
  await page.getByRole('button', { name: 'Гармошка', exact: true }).click()
  await page.getByRole('button', { name: 'Добавить блок', exact: true }).click()

  const settings = page.getByRole('region', { name: 'Настройки: Гармошка' })
  await settings.getByLabel('Заголовок блока (необязательно)').fill('Документы')
  const title = settings.getByRole('textbox', { name: 'Заголовок раздела' })
  const content = settings.getByRole('textbox', { name: 'Текст раздела' })
  const save = page.getByRole('button', {
    name: 'Сохранить черновик блоков',
    exact: true,
  })
  await save.click()
  await expect(page.getByRole('alert')).toContainText(
    'Введите заголовок раздела 1 в блоке 2 «Гармошка».',
  )
  await title.fill('Политика конфиденциальности')
  await save.click()
  await expect(page.getByRole('alert')).toContainText(
    'Введите текст раздела 1 в блоке 2 «Гармошка».',
  )
  expect(state.writes).toHaveLength(0)
  await content.fill('Содержание политики')
  await content.press('ControlOrMeta+a')
  await settings.getByRole('button', { name: 'Жирный', exact: true }).click()

  await settings.getByRole('button', { name: 'Добавить раздел' }).press('Enter')
  await expect(title).toBeFocused()
  await title.fill('Как изменить или отозвать согласие на обработку данных')
  await content.fill('Порядок отзыва согласия')
  await settings
    .getByRole('button', { name: 'Поднять раздел 2' })
    .press('Enter')
  await expect(
    settings.getByRole('button', { name: /^1\. Как изменить/ }),
  ).toBeFocused()
  await settings.getByRole('button', { name: 'Удалить раздел 1' }).click()
  await expect(
    page.getByRole('dialog', { name: 'Удалить раздел?' }),
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(
    settings.getByRole('button', { name: 'Удалить раздел 1' }),
  ).toBeFocused()

  await settings.getByRole('button', { name: 'Добавить раздел' }).click()
  await title.fill('Лишний раздел')
  await settings.getByRole('button', { name: 'Удалить раздел 3' }).click()
  await page.getByRole('button', { name: 'Удалить', exact: true }).click()
  await expect(
    settings.getByRole('button', { name: /Лишний раздел/ }),
  ).toHaveCount(0)
  await expect(title).toBeFocused()
  await expect(content.locator('strong')).toHaveText('Содержание политики')

  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
    await settings.screenshot({
      path: test.info().outputPath(`accordion-editor-${width}.png`),
    })
  }
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

  const published = state.published()
  await save.click()
  await expect
    .poll(() => state.stored().blocks?.[1])
    .toMatchObject({
      type: 'accordion',
      enabled: true,
      data: {
        title: 'Документы',
        items: [
          { title: 'Как изменить или отозвать согласие на обработку данных' },
          { title: 'Политика конфиденциальности' },
        ],
      },
    })
  expect(state.published()).toBe(published)
  await page.reload()
  await settings
    .getByRole('button', { name: '2. Политика конфиденциальности' })
    .click()
  await expect(content.locator('strong')).toHaveText('Содержание политики')
})

test('inspector tabs preserve block edits and page settings in one saved draft', async ({
  page,
}) => {
  const state = await fixture(page)
  await page.goto('/content?page=7')
  const text = page.getByRole('textbox', { name: 'Текст блока', exact: true })
  await expect(text).toHaveText('Исходный текст')
  await text.fill('Несохранённый текст блока')
  await text.press('ControlOrMeta+a')
  await page.getByRole('button', { name: 'Жирный', exact: true }).click()
  await expect(text.locator('strong')).toHaveText('Несохранённый текст блока')
  await page.getByRole('tab', { name: 'Настройки', exact: true }).click()
  await page
    .getByRole('textbox', { name: /^Название страницы/ })
    .fill('Новое название страницы')
  await page.getByRole('tab', { name: 'Блоки', exact: true }).click()
  await expect(text.locator('strong')).toHaveText('Несохранённый текст блока')
  await page
    .getByRole('tab', { name: 'Блоки', exact: true })
    .press('ArrowRight')
  await expect(
    page.getByRole('tab', { name: 'Настройки', exact: true }),
  ).toBeFocused()
  await expect(
    page.getByRole('textbox', { name: /^Название страницы/ }),
  ).toHaveValue('Новое название страницы')
  await page
    .getByRole('button', { name: 'Сохранить черновик блоков', exact: true })
    .click()
  await expect.poll(() => state.stored().title).toBe('Новое название страницы')
  expect(state.stored().blocks?.[0]?.data).toMatchObject({
    body: 'Несохранённый текст блока',
    content: {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Несохранённый текст блока',
              marks: [{ type: 'bold' }],
            },
          ],
        },
      ],
    },
  })
  expect(state.published()).not.toBe(JSON.stringify(state.stored().blocks))
  await page.reload()
  await expect(text.locator('strong')).toHaveText('Несохранённый текст блока')
  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(
      page.getByRole('toolbar', { name: 'Форматирование текста' }),
    ).toBeVisible()
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
      `overflow ${width}`,
    ).toBe(true)
    await page
      .getByRole('region', { name: 'Настройки: Текст' })
      .screenshot({ path: test.info().outputPath(`text-block-${width}.png`) })
  }
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
})
