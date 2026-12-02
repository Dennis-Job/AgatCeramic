import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const api = 'http://127.0.0.1:8015'
const site = 'https://agatceramic.example'

function structuredData(html: string): unknown[] {
  const head = html.split('</head>')[0]!
  return Array.from(
    head.matchAll(
      /<script\b[^>]*\btype="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g,
    ),
    ([, json]) => JSON.parse(json!),
  ).flat()
}

test.beforeEach(async ({ request }) => {
  await request.get(`${api}/__scenario?name=default`)
})

test('published flags control SSR robots on home, static and generic content routes', async ({
  request,
}) => {
  for (const scenario of ['default', 'indexable', 'noindex']) {
    await request.get(`${api}/__scenario?name=${scenario}`)
    for (const route of ['/', '/about', '/contacts', '/catalog', '/delivery']) {
      const response = await request.get(route)
      expect(response.status()).toBe(200)
      const html = await response.text()
      expect(html).toContain(
        `name="robots" content="${scenario === 'noindex' ? 'noindex,follow' : 'index,follow'}"`,
      )
      expect(html).toContain(
        `rel="canonical" href="https://agatceramic.example${route}"`,
      )
      expect(html).toContain(
        `property="og:url" content="https://agatceramic.example${route}"`,
      )
      if (scenario === 'noindex') expect(structuredData(html)).toEqual([])
      if (route === '/delivery') {
        expect(html).toContain('<title>Доставка — AgatCeramic</title>')
      }
    }
  }
  await request.get(`${api}/__scenario?name=default`)
  const paginated = await (await request.get('/catalog?page=2')).text()
  expect(paginated).toContain('name="robots" content="noindex,follow"')
  expect(structuredData(paginated)).toEqual([])
})

test('homepage describes the website and its publisher using the published header logo', async ({
  request,
}) => {
  await request.get(`${api}/__scenario?name=structured-data-logo`)
  const response = await request.get('/?utm_source=ad')
  expect(response.status()).toBe(200)
  expect(structuredData(await response.text())).toMatchObject([
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      '@id': `${site}/#website`,
      name: 'AgatCeramic',
      url: `${site}/`,
      publisher: { '@id': `${site}/#organization` },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      '@id': `${site}/#organization`,
      name: 'AgatCeramic',
      url: `${site}/`,
      logo: `${site}/images/home/category-tile.webp`,
    },
  ])

  for (const scenario of [
    'default',
    'appearance-error',
    'structured-data-invalid-logo',
  ]) {
    await request.get(`${api}/__scenario?name=${scenario}`)
    const response = await request.get('/')
    expect(response.status(), scenario).toBe(200)
    const [, organization] = structuredData(await response.text())
    expect(organization, scenario).toMatchObject({ '@type': 'Organization' })
    expect(organization, scenario).not.toHaveProperty('logo')
  }
})

test('indexable CMS pages describe their own type and canonical URL', async ({
  request,
}) => {
  for (const [path, type, name] of [
    ['/about', 'AboutPage', 'О нас'],
    ['/contacts', 'ContactPage', 'Контакты'],
    ['/delivery', 'WebPage', 'Доставка'],
  ]) {
    const response = await request.get(`${path}?utm_source=ad`)
    expect(response.status()).toBe(200)
    expect(structuredData(await response.text())).toMatchObject([
      {
        '@context': 'https://schema.org',
        '@type': type,
        name,
        url: `${site}${path}`,
      },
    ])
  }
})

test('client navigation replaces JSON-LD with the current page data', async ({
  page,
}) => {
  await page.goto('/')
  const scripts = page.locator('head script[type="application/ld+json"]')
  const pageTypes = () =>
    scripts.evaluateAll((elements) =>
      elements.map((script) =>
        [JSON.parse(script.textContent!)].flat().map((node) => node['@type']),
      ),
    )
  await expect.poll(pageTypes).toEqual([['WebSite', 'Organization']])
  const timeOrigin = await page.evaluate(() => performance.timeOrigin)

  await page.getByRole('link', { name: 'О нас', exact: true }).first().click()
  await expect(page).toHaveURL(/\/about$/)
  await expect.poll(pageTypes).toEqual([['AboutPage']])

  await page
    .getByRole('link', { name: 'AgatCeramic — на главную' })
    .first()
    .click()
  await expect(page).toHaveURL(/\/$/)
  await expect.poll(pageTypes).toEqual([['WebSite', 'Organization']])
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(timeOrigin)
})

test('home alias redirects and unpublished or failed generic routes fail safely', async ({
  request,
}) => {
  const home = await request.get('/home', { maxRedirects: 0 })
  expect(home.status()).toBe(301)
  expect(home.headers().location).toBe('/')
  const draft = await request.get('/draft-only')
  expect(draft.status()).toBe(404)
  expect(structuredData(await draft.text())).toEqual([])
  for (const scenario of ['missing', 'error']) {
    await request.get(`${api}/__scenario?name=${scenario}`)
    for (const route of ['/', '/delivery']) {
      const response = await request.get(route)
      expect(response.status()).toBe(scenario === 'missing' ? 404 : 503)
      const head = (await response.text()).split('</head>')[0]!
      expect(head.match(/<meta name="robots" content="([^"]+)">/)?.[1]).toMatch(
        /^noindex(?:,|$)/,
      )
      expect(
        head.match(/<link rel="canonical"|<meta property="og:url"/g),
      ).toBeNull()
      expect(structuredData(head)).toEqual([])
    }
  }
  const preview = await request.get('/preview/about')
  const previewHtml = await preview.text()
  expect(previewHtml).not.toContain('Сохранённый текст черновика')
  expect(structuredData(previewHtml)).toEqual([])
  expect(preview.headers()['x-robots-tag']).toContain('noindex')
})

test('unavailable legal pages return noindex without a canonical', async ({
  request,
}) => {
  for (const [scenario, status] of [
    ['legal-unavailable', 404],
    ['legal-error', 503],
  ] as const) {
    await request.get(`${api}/__scenario?name=${scenario}`)
    const response = await request.get('/privacy-policy')
    expect(response.status()).toBe(status)
    const head = (await response.text()).split('</head>')[0]!
    expect(head).toContain('<meta name="robots" content="noindex, follow">')
    expect(
      head.match(/<link rel="canonical"|<meta property="og:url"/g),
    ).toBeNull()
  }
})

for (const [scenario, indexable] of [
  ['standalone-missing', true],
  ['indexable', true],
  ['noindex', false],
] as const) {
  test(`catalog sitemap agrees with SSR in ${scenario}`, async ({
    request,
  }) => {
    await request.get(`${api}/__scenario?name=${scenario}`)
    const catalog = await request.get('/catalog')
    expect(catalog.status()).toBe(200)
    const head = (await catalog.text()).split('</head>')[0]!
    const url = 'https://agatceramic.example/catalog'
    expect(head).toContain(`<link rel="canonical" href="${url}">`)
    expect(head).toContain(
      `<meta name="robots" content="${indexable ? 'index' : 'noindex'},follow">`,
    )
    const sitemap = await request.get('/sitemap.xml')
    expect(sitemap.status()).toBe(200)
    expect((await sitemap.text()).split(`<loc>${url}</loc>`)).toHaveLength(
      indexable ? 2 : 1,
    )
  })
}

test('sitemap paginates published content and products, excludes noindex and uses canonical URLs', async ({
  request,
}) => {
  const response = await request.get('/sitemap.xml')
  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toContain('application/xml')
  const xml = await response.text()
  for (const path of [
    '/',
    '/delivery',
    '/legacy-page',
    '/published-address',
    '/products/test',
  ]) {
    expect(xml).toContain(`<loc>https://agatceramic.example${path}</loc>`)
  }
  expect(xml).toContain('<lastmod>2026-10-19T10:00:00Z</lastmod>')
  expect(
    xml.match(/<loc>https:\/\/agatceramic\.example\/products\/test<\/loc>/g),
  ).toHaveLength(1)
  for (const hidden of [
    'hidden-page',
    '/home',
    'draft-only',
    'draft-address',
    '/preview',
    'evil.example',
  ])
    expect(xml).not.toContain(hidden)
  const robots = await request.get('/robots.txt')
  expect(robots.status()).toBe(200)
  expect(robots.headers()['content-type']).toContain('text/plain')
  expect((await robots.text()).trim().split('\n')).toEqual([
    'User-Agent: *',
    'Disallow: /preview$',
    'Disallow: /preview/',
    'Sitemap: https://agatceramic.example/sitemap.xml',
  ])
})

test('sitemap excludes CMS slugs shadowed by storefront service and legal routes', async ({
  request,
}) => {
  await request.get(`${api}/__scenario?name=sitemap-cms-route-collisions`)
  const response = await request.get('/sitemap.xml')
  expect(response.status()).toBe(200)
  const xml = await response.text()
  expect(xml).toContain(
    '<loc>https://agatceramic.example/published-address</loc>',
  )
  for (const slug of ['cart', 'checkout', 'personal-data', 'privacy-policy']) {
    expect(xml).not.toContain(`<loc>https://agatceramic.example/${slug}</loc>`)
  }
})

test('sitemap returns 503 without partial XML on any upstream failure and permits real empty data', async ({
  request,
}) => {
  for (const scenario of [
    'sitemap-error',
    'sitemap-page-error',
    'sitemap-malformed',
    'sitemap-catalog-error',
    'sitemap-catalog-page-error',
    'sitemap-catalog-malformed',
    'sitemap-catalog-loop',
    'sitemap-catalog-moving-pages',
    'sitemap-catalog-summary-malformed',
  ]) {
    await request.get(`${api}/__scenario?name=${scenario}`)
    const response = await request.get('/sitemap.xml')
    expect(response.status()).toBe(503)
    expect(response.headers()['cache-control']).toContain('no-store')
    expect(await response.text()).not.toContain('<urlset')
  }
  await request.get(`${api}/__scenario?name=sitemap-empty`)
  const response = await request.get('/sitemap.xml')
  expect(response.status()).toBe(200)
  expect((await response.text()).match(/<loc>[^<]+<\/loc>/g)).toEqual([
    '<loc>https://agatceramic.example/catalog</loc>',
  ])
})

test('sitemap validates and deduplicates canonical product slugs across every catalog page', async ({
  request,
}) => {
  await request.get(`${api}/__scenario?name=sitemap-products`)
  const response = await request.get('/sitemap.xml')
  expect(response.status()).toBe(200)
  expect(response.headers()['cache-control']).toContain('no-store')
  const xml = await response.text()
  for (const slug of ['tile-one', 'tile-two']) {
    expect(
      xml.split(`<loc>https://agatceramic.example/products/${slug}</loc>`),
    ).toHaveLength(2)
  }
  for (const invalid of [
    'unsafe',
    'evil.example',
    'UPPER',
    '?page=',
    '?brand=',
    '?collection=',
  ]) {
    expect(xml).not.toContain(invalid)
  }
  expect(xml).toContain('<loc>https://agatceramic.example/delivery</loc>')
})

test('generic page reuses responsive accessible content and hydrates without errors', async ({
  page,
}, testInfo) => {
  const issues: string[] = []
  page.on('pageerror', (error) => issues.push(error.message))
  page.on('console', (message) => {
    if (/hydration/i.test(message.text())) issues.push(message.text())
  })
  await page.goto('/delivery')
  await expect(page.locator('main h1')).toHaveText('Доставка')
  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
    await page.screenshot({
      path: testInfo.outputPath(`delivery-${width}.png`),
      fullPage: true,
    })
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  }
  expect(issues).toEqual([])
})
