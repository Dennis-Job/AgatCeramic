import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const api = 'http://127.0.0.1:8015'
const site = 'https://agatceramic.example'

test.beforeEach(async ({ request }) => {
  await request.get(`${api}/__scenario?name=standalone-category-pages`)
})

function expectSeo(html: string, canonical: string, robots: string) {
  const head = html.split('</head>')[0]!
  expect(head.match(/<link rel="canonical"[^>]*>/g)).toEqual([
    `<link rel="canonical" href="${site}${canonical}">`,
  ])
  expect(head).toContain(`<meta name="robots" content="${robots}">`)
}

test('category SSR includes descendants and keeps path scope on filtered requests', async ({
  request,
}) => {
  const response = await request.get('/category/materials')
  expect(response.status()).toBe(200)
  const html = await response.text()
  expectSeo(html, '/category/materials', 'index,follow')
  expect(html).toMatch(/<h1[^>]*>Материалы<\/h1>/)
  expect(html).toContain('Материалы для пола и стен.')
  const document = html.split('</main>')[0]!
  expect(document).toContain('Плитка 01')
  expect(document).toContain('Плитка 02')
  expect(document).not.toContain('Ванна 01')

  for (const query of ['category=bath', 'price_from=150', 'page=2']) {
    const filtered = await request.get(`/category/materials?${query}`)
    expect(filtered.status()).toBe(200)
    const filteredHtml = await filtered.text()
    expectSeo(filteredHtml, '/category/materials', 'noindex,follow')
    const listing = filteredHtml.split('</main>')[0]!
    expect(listing).not.toContain('Ванна 01')
    if (query === 'category=bath') expect(listing).toContain('Плитка 01')
    if (query === 'price_from=150') {
      expect(listing).toContain('Плитка 02')
      expect(listing).not.toContain('Плитка 01')
    }
  }
})

test('managed metadata supplies the preferred canonical and retains the category heading', async ({
  request,
}) => {
  await request.get(`${api}/__scenario?name=standalone-category-pages-managed`)
  const response = await request.get('/category/mosaic')
  expect(response.status()).toBe(200)
  const html = await response.text()
  expectSeo(html, '/category/tile', 'index,follow')
  expect(html).toMatch(/<h1[^>]*>Мозаика<\/h1>/)
  expect(html).toContain('<title>Мозаика для интерьера</title>')
  expect(html).toContain(
    'name="description" content="Метаописание мозаики из настроек."',
  )
  expect(html).toContain('property="og:title" content="Мозаика для соцсетей"')
  expect(html).toContain(
    'property="og:description" content="Описание мозаики для соцсетей."',
  )
  expect(html).toContain(
    `property="og:image" content="${site}/images/home/materials.webp"`,
  )
})

test('legacy category filters emit noindex and prefer the matching category route', async ({
  request,
}) => {
  for (const [query, canonical] of [
    ['category=materials', '/category/materials'],
    ['category=missing', '/catalog'],
  ]) {
    const response = await request.get(`/catalog?${query}`, { maxRedirects: 0 })
    expect(response.status()).toBe(200)
    expectSeo(await response.text(), canonical!, 'noindex,follow')
  }

  await request.get(`${api}/__scenario?name=standalone-managed-seo`)
  const overridden = await request.get('/catalog?category=tile')
  expectSeo(await overridden.text(), '/delivery', 'noindex,follow')
})

test('empty categories are indexable while absent categories and upstream failures are noindex', async ({
  page,
  request,
}) => {
  const empty = await page.goto('/category/showers')
  expect(empty?.status()).toBe(200)
  expectSeo(await empty!.text(), '/category/showers', 'index,follow')
  await expect(
    page.getByRole('heading', { level: 1, name: 'Душевые кабины' }),
  ).toBeVisible()
  await expect(
    page.getByText('По вашему запросу ничего не найдено', { exact: true }),
  ).toBeVisible()
  await expect(page.locator('.product-card')).toHaveCount(0)

  for (const [scenario, slug, status] of [
    ['standalone-category-pages', 'missing', 404],
    ['standalone-category-pages', 'disabled', 404],
    ['standalone-category-pages-error', 'materials', 503],
    ['standalone-category-pages-products-error', 'materials', 503],
  ] as const) {
    await request.get(`${api}/__scenario?name=${scenario}`)
    const failed = await request.get(`/category/${slug}`)
    expect(failed.status()).toBe(status)
    const head = (await failed.text()).split('</head>')[0]!
    expect(head).toContain('<meta name="robots" content="noindex,follow">')
    expect(head).not.toContain('rel="canonical"')
  }
})

test('category sitemap paginates, deduplicates, and omits alternate sources and filter URLs', async ({
  request,
}) => {
  await request.get(`${api}/__scenario?name=sitemap-categories`)
  const response = await request.get('/sitemap.xml')
  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toContain('application/xml')
  const xml = await response.text()
  for (const slug of ['materials', 'tile', 'bath', 'showers'])
    expect(xml.split(`<loc>${site}/category/${slug}</loc>`)).toHaveLength(2)
  for (const ignored of [
    '/category/disabled',
    '/category/mosaic',
    '/category/plumbing',
    '/category/unlisted',
    'Invalid-Category',
    'external.example',
    '?category=',
  ])
    expect(xml).not.toContain(ignored)

  for (const scenario of [
    'sitemap-categories-page-error',
    'sitemap-categories-malformed',
  ]) {
    await request.get(`${api}/__scenario?name=${scenario}`)
    const failed = await request.get('/sitemap.xml')
    expect(failed.status()).toBe(503)
    expect(failed.headers()['cache-control']).toContain('no-store')
    expect(await failed.text()).not.toContain('<urlset')
  }
})

test('product breadcrumb links to an indexable category rather than a catalog filter', async ({
  page,
  request,
}) => {
  const response = await page.goto('/products/product-1')
  expect(response?.status()).toBe(200)
  const scripts = await page
    .locator('head script[type="application/ld+json"]')
    .allTextContents()
  expect(scripts.join('')).toContain(`"item":"${site}/category/porcelain"`)
  await expect(
    page
      .locator('main')
      .getByRole('link', { name: 'Керамогранит', exact: true }),
  ).toHaveAttribute('href', '/category/porcelain')
  const category = await request.get('/category/porcelain')
  expect(category.status()).toBe(200)
  expectSeo(await category.text(), '/category/porcelain', 'index,follow')
})

test('category layout stays accessible at five widths and desktop category links use clean paths', async ({
  page,
}, testInfo) => {
  const issues: string[] = []
  page.on('pageerror', (error) => issues.push(error.message))
  page.on('console', (message) => {
    if (/hydration/i.test(message.text())) issues.push(message.text())
  })
  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/category/materials')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Материалы' }),
    ).toBeVisible()
    const image = page
      .locator('main img[src$="/images/home/materials.webp"]')
      .first()
    await expect(image).toBeVisible()
    expect(
      await image.evaluate(
        (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
      ),
    ).toBe(true)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
    const { violations } = await new AxeBuilder({ page })
      .include('main')
      .analyze()
    // The approved ProductCard placeholder contrast is recorded in CLIENT_UI_KIT.md.
    expect(
      violations.filter(
        ({ id, nodes }) =>
          id !== 'color-contrast' ||
          nodes.some(
            ({ html }) => !html.startsWith('<span class="image-empty"'),
          ),
      ),
    ).toEqual([])
    await page.screenshot({
      path: testInfo.outputPath(`category-${width}.png`),
      fullPage: true,
    })
  }
  const nav = page.getByRole('navigation', { name: 'Категории каталога' })
  await nav.getByRole('button', { name: 'Материалы', exact: true }).click()
  const tile = nav.getByRole('link', { name: 'Плитка', exact: true })
  await expect(tile).toHaveAttribute('href', '/category/tile')
  await tile.click()
  await expect(page).toHaveURL(/\/category\/tile$/)
  await expect(
    page.getByRole('heading', { level: 1, name: 'Плитка' }),
  ).toBeVisible()
  const all = nav.getByRole('link', { name: 'Все товары', exact: true })
  await expect(all).toHaveAttribute('href', '/catalog')
  await all.click()
  await expect(page).toHaveURL(/\/catalog$/)
  expect(issues).toEqual([])
})

test('mobile category selection stays a draft until Apply and links to the new scope', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/category/materials')
  await page.getByRole('button', { name: 'Фильтры', exact: true }).click()
  const drawer = page.getByRole('dialog', { name: 'Фильтры каталога' })
  await drawer.getByRole('button', { name: 'Сантехника', exact: true }).click()
  await drawer.getByRole('button', { name: 'Ванны', exact: true }).click()
  await expect(page).toHaveURL(/\/category\/materials$/)
  await page.screenshot({
    path: testInfo.outputPath('category-mobile-draft.png'),
  })
  await drawer.getByRole('button', { name: 'Применить', exact: true }).click()
  await expect(page).toHaveURL(/\/category\/bath$/)
  await expect(
    page.getByRole('heading', { level: 1, name: 'Ванны' }),
  ).toBeVisible()
  await expect(drawer).toBeHidden()
})
