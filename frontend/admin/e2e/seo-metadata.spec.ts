import { expect, test, type Page } from './fixtures'
import AxeBuilder from './approvedAccessibility'
import { mockAdminBaseline } from './adminBaselineApi'

const emptySeo = {
  title: null,
  description: null,
  og_title: null,
  og_description: null,
  og_image_media_id: null,
  canonical_path: null,
  robots: null,
}
const imageUrl = '/images/seo-image.png'
const product = {
  id: 1,
  name: 'Керамогранит для просторных гостиных и загородных домов',
  slug: 'porcelain-for-living-rooms-and-country-houses',
  image_url: imageUrl,
}
const secondProduct = {
  id: 2,
  name: 'Глазурованная плитка',
  slug: 'glazed-tiles',
  image_url: null,
}
const pagedProduct = {
  id: 3,
  name: 'Матовая плитка',
  slug: 'matte-tiles',
  image_url: imageUrl,
}
const category = {
  id: 1,
  name: 'Керамогранит',
  slug: 'porcelain',
  image_url: null,
}
const brand = {
  id: 1,
  name: 'Agat Keramik',
  slug: 'agat-keramik',
  image_url: null,
}
const automatic = {
  title: 'Автоматический заголовок из карточки',
  description: 'Автоматическое описание из карточки',
  og_title: 'Заголовок из карточки для ссылки',
  og_description: 'Описание из карточки для ссылки',
  og_image_url: imageUrl,
  robots: 'index,follow',
}
const imageFile = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAF0lEQVR4nGOYtnxtcetEhuLWidOWrwUAL+4G5+1XpeUAAAAASUVORK5CYII=',
  'base64',
)

const row = (page: Page, entity = product.name) =>
  page.getByRole('button', { name: `Редактировать SEO — ${entity}` })
const panel = (page: Page, entity = product.name) =>
  page.getByRole('region', { name: entity, exact: true })

const generateLabel = 'Сгенерировать черновики'
const availabilityPath = '/api/v1/admin/seo-metadata/ai-drafts'
const draftsPath = '/api/v1/admin/seo-metadata/product/1/ai-drafts'
const variants = [
  {
    title: 'Керамогранит для гостиной',
    description: 'Коллекция для гостиных и загородных домов.',
  },
  {
    title: 'Керамогранит для просторных помещений',
    description: `Покрытие для гостиной. ${'Оченьдлинноенеразрывноеслово'.repeat(12)}`,
  },
]

async function setup(
  page: Page,
  permissions = ['seo.manage'],
  aiDraftsAvailable = false,
) {
  await mockAdminBaseline(page)
  await page.route('**/api/v1/admin/auth/me', (route) =>
    route.fulfill({
      json: {
        data: {
          id: 1,
          name: 'Менеджер',
          email: 'seo@example.test',
          status: 'active',
          permissions,
        },
      },
    }),
  )
  const writes: unknown[] = []
  const overridesByEntity = new Map<
    string,
    Record<string, string | number | null>
  >([['product/1', { ...emptySeo, title: 'Исходный SEO-заголовок' }]])
  const paginate = (data: unknown[], currentPage = 1, lastPage = 1) => ({
    data,
    links: { first: null, last: null, prev: null, next: null },
    meta: {
      current_page: currentPage,
      last_page: lastPage,
      per_page: 25,
      total: lastPage > 1 ? 26 : data.length,
    },
  })
  await page.route(`**${imageUrl}`, (route) =>
    route.fulfill({ contentType: 'image/png', body: imageFile }),
  )
  await page.route('**/api/v1/admin/seo-metadata/**', (route) => {
    const url = new URL(route.request().url())
    const [type, id] = url.pathname.split('/').slice(5)
    if (type === 'ai-drafts') {
      expect(route.request().method()).toBe('GET')
      return route.fulfill({ json: { data: { available: aiDraftsAvailable } } })
    }
    if (type === 'images') {
      return route.fulfill({
        json: paginate([
          {
            id: 15,
            kind: 'image',
            title: 'Плитка в интерьере',
            alt: 'Плитка в гостиной',
            url: imageUrl,
            thumbnail_url: null,
            mime_type: 'image/png',
            size: imageFile.length,
            width: 2,
            height: 2,
            created_at: '',
            updated_at: '',
          },
        ]),
      })
    }
    const entities =
      type === 'category'
        ? [category]
        : type === 'brand'
          ? [brand]
          : [product, secondProduct]
    if (!id) {
      const query = url.searchParams.get('search')?.toLowerCase()
      const pageNumber = Number(url.searchParams.get('page') ?? 1)
      const results = query
        ? entities.filter((entity) => entity.name.toLowerCase().includes(query))
        : entities
      return route.fulfill({
        json: paginate(
          pageNumber === 2 ? [pagedProduct] : results,
          pageNumber,
          query || type !== 'product' ? 1 : 2,
        ),
      })
    }
    const entity = [...entities, pagedProduct].find(
      (item) => String(item.id) === id,
    )!
    const key = `${type}/${id}`
    let saved = overridesByEntity.get(key) ?? emptySeo
    if (route.request().method() === 'PUT') {
      saved = route.request().postDataJSON()
      overridesByEntity.set(key, saved)
      writes.push(saved)
    }
    return route.fulfill({
      json: {
        data: {
          ...entity,
          defaults: {
            ...automatic,
            og_image_url: entity.image_url,
            canonical_path: `/${type === 'product' ? 'products' : type}/${entity.slug}`,
          },
          seo: {
            ...saved,
            og_image_url: saved.og_image_media_id === 15 ? imageUrl : null,
          },
        },
      },
    })
  })
  return writes
}

test('AI SEO previews leave fields and saved data intact until the editor transfers and saves a variant', async ({
  page,
}) => {
  const writes = await setup(page, ['seo.manage'], true)
  await page.route(`**${draftsPath}`, (route) => {
    expect(route.request().method()).toBe('POST')
    expect(route.request().postData()).toBeNull()
    return route.fulfill({ json: { data: { variants } } })
  })
  await page.goto('/seo')
  const editor = panel(page)
  const title = editor.getByRole('textbox', { name: 'Заголовок страницы' })
  const description = editor.getByRole('textbox', { name: 'Описание страницы' })
  const canonical = editor.getByRole('textbox', {
    name: 'Основной адрес (canonical)',
  })
  const save = editor.getByRole('button', { name: 'Сохранить' })

  await editor.getByRole('button', { name: generateLabel }).press('Enter')
  await expect(
    editor.getByText(variants[0]!.title, { exact: true }),
  ).toBeVisible()
  await expect(editor.getByText(variants[1]!.description)).toBeVisible()
  await expect(title).toHaveValue('Исходный SEO-заголовок')
  await expect(description).toHaveValue(automatic.description)
  await expect(save).toBeDisabled()
  expect(writes).toHaveLength(0)

  await editor
    .getByRole('button', { name: 'Изменить — Заголовок страницы' })
    .click()
  await title.fill('Несохранённый заголовок редактора')
  await editor
    .getByRole('button', { name: 'Настроить — Основной адрес (canonical)' })
    .click()
  await canonical.fill('/products/glazed-tiles')
  const apply = editor.getByRole('button', {
    name: 'Перенести в поля — вариант 2',
  })
  page.once('dialog', (confirmation) => confirmation.dismiss())
  await apply.press('Enter')
  await expect(title).toHaveValue('Несохранённый заголовок редактора')
  await expect(description).toHaveValue(automatic.description)
  await expect(apply).toBeFocused()
  expect(writes).toHaveLength(0)

  page.once('dialog', (confirmation) => confirmation.accept())
  await apply.press('Enter')
  await expect(title).toBeFocused()
  await expect(title).toHaveValue(variants[1]!.title)
  await expect(description).toHaveValue(variants[1]!.description)
  await expect(canonical).toHaveValue('/products/glazed-tiles')
  await expect(title).toBeEditable()
  await expect(description).toBeEditable()
  await description.fill('Описание после редактирования')
  expect(writes).toHaveLength(0)
  await save.click()
  await expect
    .poll(() => writes[0])
    .toEqual({
      ...emptySeo,
      title: variants[1]!.title,
      description: 'Описание после редактирования',
      canonical_path: '/products/glazed-tiles',
    })
  await expect(save).toBeDisabled()
  await expect(
    editor.getByRole('button', { name: generateLabel }),
  ).toBeVisible()
})

test('AI SEO is hidden when unavailable and handles generation errors with retry', async ({
  page,
  browserIssueGuard,
}) => {
  await setup(page)
  await page.goto('/seo')
  await expect(
    panel(page).getByRole('textbox', { name: 'Заголовок страницы' }),
  ).toHaveValue('Исходный SEO-заголовок')
  await expect(
    panel(page).getByRole('button', { name: generateLabel }),
  ).toHaveCount(0)
  browserIssueGuard.allowApiError(503, availabilityPath)
  await page.route(`**${availabilityPath}`, (route) =>
    route.fulfill({
      status: 503,
      json: { error: { message: 'Временно недоступно.' } },
    }),
  )
  await page.reload()
  await expect(
    panel(page).getByRole('textbox', { name: 'Заголовок страницы' }),
  ).toHaveValue('Исходный SEO-заголовок')
  await expect(
    panel(page).getByRole('button', { name: generateLabel }),
  ).toHaveCount(0)
  await page.unroute(`**${availabilityPath}`)

  const writes = await setup(page, ['seo.manage'], true)
  const errors = [
    { status: 429, message: 'Слишком много запросов. Попробуйте позже.' },
    { status: 502, message: 'Не удалось получить ответ от модели.' },
    { status: 503, message: 'Генерация временно недоступна.' },
  ]
  for (const { status } of errors)
    browserIssueGuard.allowApiError(status, draftsPath)
  const errorsToReturn = [...errors]
  await page.route(`**${draftsPath}`, (route) => {
    const error = errorsToReturn.shift()
    return error
      ? route.fulfill({
          status: error.status,
          json: { error: { message: error.message } },
        })
      : route.fulfill({ json: { data: { variants: variants.slice(0, 1) } } })
  })
  await page.reload()
  const editor = panel(page)
  const generate = editor.getByRole('button', { name: generateLabel })
  for (const { message } of errors) {
    await generate.click()
    await expect(editor.getByRole('alert')).toHaveText(message)
    await expect(generate).toBeEnabled()
  }
  await generate.press('Enter')
  await expect(
    editor.getByText(variants[0]!.title, { exact: true }),
  ).toBeVisible()
  await expect(editor.getByRole('alert')).toHaveCount(0)
  await expect(editor.getByRole('button', { name: 'Сохранить' })).toBeDisabled()
  expect(writes).toHaveLength(0)
})

test('AI SEO ignores pending previews after switching entities', async ({
  page,
}) => {
  const writes = await setup(page, ['seo.manage'], true)
  const pending = Promise.withResolvers<void>()
  await page.route(`**${draftsPath}`, async (route) => {
    await pending.promise
    await route.fulfill({ json: { data: { variants } } })
  })
  await page.goto('/seo')
  const editor = panel(page)
  const generate = editor.getByRole('button', { name: generateLabel })
  try {
    const request = page.waitForRequest(`**${draftsPath}`)
    await generate.click()
    await request
    await expect(generate).toBeDisabled()
    await expect(editor.getByRole('status')).toHaveText('Создаём черновики…')
    await row(page, secondProduct.name).click()
    const next = panel(page, secondProduct.name)
    await expect(
      next.getByRole('button', { name: generateLabel }),
    ).toBeEnabled()
    pending.resolve()
    await expect(
      next.getByText(variants[0]!.title, { exact: true }),
    ).toHaveCount(0)
    await row(page).click()
    await expect(
      editor.getByRole('button', { name: generateLabel }),
    ).toBeEnabled()
    await expect(
      editor.getByText(variants[0]!.title, { exact: true }),
    ).toHaveCount(0)
    expect(writes).toHaveLength(0)
  } finally {
    pending.resolve()
  }
})

test('AI SEO previews remain accessible at the supported widths', async ({
  page,
}) => {
  test.setTimeout(60_000)
  await setup(page, ['seo.manage'], true)
  const longDescription =
    variants[0]!.description +
    ' Керамогранит'.repeat(28) +
    ' '.concat('ПродолжениеБезПробелов'.repeat(8))
  await page.route(`**${draftsPath}`, (route) =>
    route.fulfill({
      json: {
        data: { variants: [{ ...variants[0], description: longDescription }] },
      },
    }),
  )

  await page.setViewportSize({ width: 320, height: 900 })
  await page.goto('/seo')
  await row(page).press('Enter')
  const drafts = panel(page).getByRole('region', { name: 'Черновики от ИИ' })
  const generate = drafts.getByRole('button', { name: generateLabel })
  await generate.press('Enter')
  await expect(drafts.getByText(longDescription)).toBeVisible()
  await expect(generate).toBeFocused()

  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    if (width === 320 || width === 1280)
      await drafts.screenshot({
        path: test.info().outputPath(`seo-ai-drafts-${width}.png`),
      })
  }

  await drafts.getByRole('button', { name: 'Закрыть варианты' }).press('Enter')
  await expect(drafts.getByText(longDescription)).toHaveCount(0)
  await expect(generate).toBeFocused()
})

test('saves and resets the robots override through the keyboard', async ({
  page,
}) => {
  const writes = await setup(page)
  await page.goto('/seo')
  const editor = panel(page)
  const robots = editor.getByRole('button', { name: 'Правила индексации' })
  const save = editor.getByRole('button', { name: 'Сохранить' })
  await expect(robots).toHaveText('Автоматически (index,follow)')
  await expect(save).toBeDisabled()
  await robots.focus()
  await robots.press('Enter')
  const automatic = page.getByRole('button', {
    name: 'Автоматически (index,follow)',
  })
  await expect(automatic).toBeFocused()
  await automatic.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  const blocked = page.getByRole('button', {
    name: 'Не индексировать · follow',
  })
  await expect(blocked).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(robots).toBeFocused()
  await save.click()
  await expect.poll(() => writes[0]).toMatchObject({ robots: 'noindex,follow' })
  await expect(editor.getByRole('status')).toHaveText('Метаданные сохранены.')
  await page.reload()
  await expect(robots).toHaveText('Не индексировать · follow')
  await robots.click()
  await automatic.click()
  await save.click()
  await expect.poll(() => writes[1]).toMatchObject({ robots: null })
  await expect(robots).toHaveText('Автоматически (index,follow)')
})

test('inheritance persists only after a deliberate override', async ({
  page,
}) => {
  const writes = await setup(page)
  await page.goto('/seo')
  const editor = panel(page)
  const savedTitle = editor.getByRole('textbox', { name: 'Заголовок страницы' })
  await expect(savedTitle).toHaveValue('Исходный SEO-заголовок')
  await expect(savedTitle).toHaveAttribute('readonly', '')
  const desc = editor.getByRole('textbox', { name: 'Описание страницы' })
  await expect(desc).toHaveValue(automatic.description)
  await expect(desc).toHaveAttribute('readonly', '')
  await expect(desc).toHaveAccessibleDescription('Автоматически')
  await expect(
    editor.getByRole('button', { name: 'Очистить поле', exact: true }),
  ).toHaveCount(0)
  const disclosure = editor.getByRole('button', {
    name: 'Соцсети и мессенджеры',
  })
  await expect(disclosure).toHaveAttribute('aria-expanded', 'true')
  await disclosure.click()
  await expect(disclosure).toHaveAttribute('aria-expanded', 'false')
  await expect(
    editor.getByRole('textbox', { name: 'Заголовок Open Graph' }),
  ).toBeHidden()
  await editor
    .getByRole('button', { name: 'Настроить — Описание страницы' })
    .click()
  await expect(desc).toBeFocused()
  await expect(desc).not.toHaveAttribute('readonly', '')
  const save = editor.getByRole('button', { name: 'Сохранить' })
  await expect(save).toBeDisabled()
  await desc.fill('  Описание для собственной выдачи  ')
  await disclosure.click()
  await page.screenshot({
    path: test.info().outputPath('seo-editing-expanded.png'),
    fullPage: true,
    animations: 'disabled',
  })
  await expect(
    editor.getByRole('textbox', { name: 'Описание Open Graph' }),
  ).toHaveValue('Описание для собственной выдачи')
  await expect(
    editor.getByRole('img', { name: 'Автоматическое изображение Open Graph' }),
  ).toBeVisible()
  await save.click()
  await expect
    .poll(() => writes[0])
    .toMatchObject({
      description: 'Описание для собственной выдачи',
      og_description: null,
    })
  await expect(desc).toHaveAttribute('readonly', '')

  const linkTitle = editor.getByRole('textbox', {
    name: 'Заголовок Open Graph',
  })
  await expect(linkTitle).toHaveValue('Исходный SEO-заголовок')
  const linkDescription = editor.getByRole('textbox', {
    name: 'Описание Open Graph',
  })
  await editor
    .getByRole('button', { name: 'Настроить — Описание Open Graph' })
    .click()
  await linkDescription.fill('')
  await editor
    .getByRole('button', { name: 'Настроить — Заголовок Open Graph' })
    .click()
  await expect(save).toBeDisabled()
  await editor
    .getByRole('button', {
      name: 'Оставить своё значение — Заголовок Open Graph',
    })
    .click()
  await save.click()
  await expect
    .poll(() => writes[1])
    .toMatchObject({ og_title: 'Исходный SEO-заголовок' })
  await expect(linkDescription).toHaveValue('Описание для собственной выдачи')
  await expect(linkDescription).toHaveAttribute('readonly', '')
})

test('SEO permission grants split-view navigation, media choice and individual reset', async ({
  page,
}) => {
  const writes = await setup(page)
  await page.goto('/')
  const nav = page.getByRole('navigation', { name: 'Основная навигация' })
  await expect(
    nav.getByRole('button', { name: 'Товары', exact: true }),
  ).toHaveCount(0)
  await nav.getByRole('link', { name: 'SEO', exact: true }).click()
  await expect(page).toHaveURL('/seo')
  await expect(panel(page)).toBeVisible()
  await expect(row(page)).toHaveAttribute('aria-current', 'true')
  await page.getByRole('button', { name: 'Следующая страница' }).click()
  await expect(row(page, pagedProduct.name)).toBeVisible()
  const search = page.getByRole('textbox', { name: 'Поиск в каталоге' })
  await search.fill('Несуществующий товар')
  await expect(page.getByText('Ничего не найдено.')).toBeVisible()
  await search.fill('Керамогранит')
  await row(page).click()

  const editor = panel(page)
  const title = editor.getByRole('textbox', { name: 'Заголовок страницы' })
  await editor
    .getByRole('button', { name: 'Изменить — Заголовок страницы' })
    .click()
  await title.fill('  Новый заголовок  ')
  await editor
    .getByRole('button', { name: 'Настроить — Описание Open Graph' })
    .click()
  await editor
    .getByRole('textbox', { name: 'Описание Open Graph' })
    .fill('Для социальных сетей')
  await editor
    .getByRole('button', { name: 'Настроить — Изображение Open Graph' })
    .click()
  await expect(editor.locator('#seo-image-label')).toBeFocused()
  await editor
    .getByRole('button', { name: 'Изображение Open Graph', exact: true })
    .click()
  await expect(
    page.getByRole('button', { name: 'Автоматическое изображение' }),
  ).toBeVisible()
  await page.screenshot({
    path: test.info().outputPath('seo-image-picker.png'),
    animations: 'disabled',
  })
  await page.getByRole('button', { name: 'Плитка в интерьере (#15)' }).click()
  const save = editor.getByRole('button', { name: 'Сохранить' })
  await save.click()
  await expect(
    editor.getByRole('status').filter({ hasText: 'Метаданные сохранены.' }),
  ).toBeInViewport()
  await expect(
    editor.getByRole('button', {
      name: 'Выбрать другое — Изображение Open Graph',
    }),
  ).toBeVisible()
  const image = editor.getByRole('img', {
    name: 'Сохранённое изображение Open Graph',
  })
  await image.scrollIntoViewIfNeeded()
  await expect
    .poll(() =>
      image.evaluate((element) => (element as HTMLImageElement).naturalWidth),
    )
    .toBe(2)
  await page.screenshot({
    path: test.info().outputPath('seo-image-saved.png'),
    animations: 'disabled',
  })
  expect(writes[0]).toEqual({
    title: 'Новый заголовок',
    description: null,
    og_title: null,
    og_description: 'Для социальных сетей',
    og_image_media_id: 15,
    canonical_path: null,
    robots: null,
  })
  await editor
    .getByRole('button', { name: 'Сбросить — Заголовок страницы' })
    .click()
  await expect(title).toHaveValue(automatic.title)
  await expect(
    editor.getByRole('textbox', { name: 'Заголовок Open Graph' }),
  ).toHaveValue(automatic.og_title)
  expect(writes).toHaveLength(1)
  await save.click()
  await expect
    .poll(() => writes[1])
    .toMatchObject({
      title: null,
      og_description: 'Для социальных сетей',
      og_image_media_id: 15,
    })
  await editor
    .getByRole('button', { name: 'Сбросить — Изображение Open Graph' })
    .click()
  await expect(
    editor.getByRole('img', { name: 'Автоматическое изображение Open Graph' }),
  ).toBeVisible()
  await expect(
    editor.getByRole('button', { name: 'Настроить — Изображение Open Graph' }),
  ).toBeFocused()
  expect(writes).toHaveLength(2)
  await editor.getByRole('button', { name: 'Очистить поля' }).click()
  await save.click()
  await expect.poll(() => writes[2]).toEqual(emptySeo)
  await page.getByRole('tab', { name: 'Категории' }).click()
  await expect(panel(page, category.name)).toBeVisible()
  await expect(
    panel(page, category.name).getByText('Изображение не задано'),
  ).toBeVisible()
  await expect(
    panel(page, category.name).getByRole('textbox', {
      name: 'Основной адрес (canonical)',
    }),
  ).toHaveValue(`/category/${category.slug}`)
  await page.getByRole('tab', { name: 'Категории' }).press('ArrowRight')
  await expect(panel(page, brand.name)).toBeVisible()
})

test('canonical can inherit, save a target and return to automatic', async ({
  page,
  browserIssueGuard,
}) => {
  const writes = await setup(page)
  const path = '/api/v1/admin/seo-metadata/product/1'
  const formatError = 'Укажите путь публичной страницы витрины.'
  browserIssueGuard.allowApiError(422, path)
  await page.route(`**${path}`, (route) => {
    if (
      route.request().method() !== 'PUT' ||
      route.request().postDataJSON().canonical_path !== 'https://elsewhere.test'
    )
      return route.fallback()
    return route.fulfill({
      status: 422,
      json: { error: { details: { canonical_path: [formatError] } } },
    })
  })
  await page.goto('/seo')
  const editor = panel(page)
  const canonical = editor.getByRole('textbox', {
    name: 'Основной адрес (canonical)',
  })
  const customize = editor.getByRole('button', {
    name: 'Настроить — Основной адрес (canonical)',
  })
  const save = editor.getByRole('button', { name: 'Сохранить' })
  await expect(canonical).toHaveValue(`/products/${product.slug}`)
  await expect(canonical).toHaveAccessibleDescription('Автоматически')
  await customize.press('Enter')
  await expect(canonical).toBeFocused()
  await canonical.fill('https://elsewhere.test')
  await save.click()
  await expect(editor.getByRole('alert')).toHaveText(formatError)
  await expect(canonical).toHaveValue('https://elsewhere.test')
  await canonical.fill('/products/glazed-tiles')
  await save.click()
  await expect
    .poll(() => writes[0])
    .toMatchObject({ canonical_path: '/products/glazed-tiles' })
  await expect(canonical).toHaveAttribute('readonly', '')
  await editor
    .getByRole('button', { name: 'Сбросить — Основной адрес (canonical)' })
    .press('Enter')
  await expect(customize).toBeFocused()
  await expect(canonical).toHaveValue(`/products/${product.slug}`)
  await save.click()
  await expect.poll(() => writes[1]).toMatchObject({ canonical_path: null })
})

test('catalog access alone cannot open or navigate to SEO', async ({
  page,
}) => {
  await setup(page, ['catalog.manage'])
  await page.goto('/seo')
  await expect(page).toHaveURL('/403')
  await expect(
    page.getByRole('link', { name: 'SEO', exact: true }),
  ).toHaveCount(0)
})

test('a failed SEO save keeps the draft available for retry', async ({
  page,
  browserIssueGuard,
}) => {
  const writes = await setup(page)
  const path = '/api/v1/admin/seo-metadata/product/1'
  browserIssueGuard.allowApiError(422, path)
  let failSave = true
  await page.route(`**${path}`, (route) => {
    if (route.request().method() !== 'PUT' || !failSave) return route.fallback()
    failSave = false
    return route.fulfill({
      status: 422,
      json: { error: { message: 'Не удалось сохранить метаданные.' } },
    })
  })
  await page.goto('/seo')
  const editor = panel(page)
  await editor
    .getByRole('button', { name: 'Изменить — Заголовок страницы' })
    .click()
  const title = editor.getByRole('textbox', { name: 'Заголовок страницы' })
  await title.fill('Текст, который нужно сохранить')
  const save = editor.getByRole('button', { name: 'Сохранить' })
  await save.click()
  await expect(editor.getByRole('alert')).toHaveText(
    'Не удалось сохранить метаданные.',
  )
  await expect(title).toHaveValue('Текст, который нужно сохранить')
  await expect(title).not.toHaveAttribute('readonly', '')
  await save.click()
  await expect
    .poll(() => writes[0])
    .toMatchObject({ title: 'Текст, который нужно сохранить' })
})

test('changing a row, a tab or the route protects unsaved metadata', async ({
  page,
}) => {
  const writes = await setup(page)
  await page.goto('/seo')
  const editor = panel(page)
  await editor
    .getByRole('button', { name: 'Изменить — Заголовок страницы' })
    .click()
  const title = editor.getByRole('textbox', { name: 'Заголовок страницы' })
  await title.fill('Несохранённый текст')
  page.once('dialog', (confirmation) => confirmation.dismiss())
  await row(page, secondProduct.name).click()
  await expect(title).toHaveValue('Несохранённый текст')
  const categories = page.getByRole('tab', { name: 'Категории' })
  page.once('dialog', (confirmation) => confirmation.dismiss())
  await categories.click()
  await expect(page.getByRole('tab', { name: 'Товары' })).toBeFocused()
  await expect(title).toHaveValue('Несохранённый текст')
  const home = page.getByRole('link', { name: 'Главная', exact: true })
  page.once('dialog', (confirmation) => confirmation.dismiss())
  await home.click()
  await expect(page).toHaveURL('/seo')
  page.once('dialog', (confirmation) => confirmation.accept())
  await row(page, secondProduct.name).click()
  const next = panel(page, secondProduct.name)
  await expect(
    next.getByRole('textbox', { name: 'Заголовок страницы' }),
  ).toHaveValue(automatic.title)
  await expect(next.getByText('Изображение не задано')).toBeVisible()
  await home.click()
  await expect(page).toHaveURL('/')
  expect(writes).toHaveLength(0)
})

test('the split editor and narrow record navigation fit required widths', async ({
  page,
}) => {
  test.setTimeout(60_000)
  await setup(page)
  await page.goto('/seo')
  const editor = panel(page)
  for (const width of [320, 640, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(row(page)).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)
    await page.screenshot({
      path: test.info().outputPath(`seo-list-${width}.png`),
      fullPage: true,
      animations: 'disabled',
    })
    if (width < 1024) {
      await expect(editor).toBeHidden()
      await row(page).press('Enter')
      await expect(row(page)).toBeHidden()
    } else await row(page).press('Enter')
    await expect(
      editor.getByRole('textbox', { name: 'Описание страницы' }),
    ).toHaveValue(automatic.description)
    await expect(
      editor.getByRole('textbox', { name: 'Основной адрес (canonical)' }),
    ).toHaveValue(`/products/${product.slug}`)
    await expect(
      editor.getByRole('heading', { name: product.name }),
    ).toBeFocused()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await page.screenshot({
      path: test.info().outputPath(`seo-metadata-${width}.png`),
      fullPage: true,
      animations: 'disabled',
    })
    const robots = editor.getByRole('button', { name: 'Правила индексации' })
    await robots.click()
    const menu = page.getByRole('group', {
      name: 'Правила индексации: варианты',
    })
    await expect(menu.getByRole('button')).toHaveCount(5)
    const bounds = await menu.boundingBox()
    expect(bounds).not.toBeNull()
    expect(bounds!.x).toBeGreaterThanOrEqual(0)
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width)
    await page.screenshot({
      path: test.info().outputPath(`seo-robots-menu-${width}.png`),
      animations: 'disabled',
    })
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(robots).toBeFocused()
    if (width < 1024) {
      await editor.getByRole('button', { name: 'К списку' }).click()
      await expect(row(page)).toBeFocused()
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    } else await expect(row(page)).toBeVisible()
  }
  await page.reload()
  await expect(
    editor.getByRole('textbox', { name: 'Описание страницы' }),
  ).toHaveValue(automatic.description)
  const image = editor.getByRole('img', {
    name: 'Автоматическое изображение Open Graph',
  })
  await expect
    .poll(() =>
      image.evaluate((element) => (element as HTMLImageElement).naturalWidth),
    )
    .toBe(2)
  await page.screenshot({
    path: test.info().outputPath('seo-workspace-desktop.png'),
    fullPage: true,
    animations: 'disabled',
  })
})
