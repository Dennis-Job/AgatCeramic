import { expect, test } from '@playwright/test'

test.beforeEach(async ({ request }) => {
  await request.get(
    'http://127.0.0.1:8015/__scenario?name=standalone-managed-seo',
  )
})

const site = 'https://agatceramic.example'
const pages = [
  {
    path: '/products/product-1',
    canonical: '/products/product-2',
    socialUrl: '/products/product-1',
    title: 'SEO товара',
    description: 'Метаописание товара',
    ogTitle: 'Товар для соцсетей',
    ogDescription: 'Описание товара для соцсетей',
    ogImage: 'http://127.0.0.1:8015/storage/seo-product.webp',
    robots: 'index,follow',
  },
  {
    path: '/brand/atlas?category=tile',
    canonical: '/brand/beta',
    socialUrl: '/brand/atlas',
    title: 'SEO бренда',
    description: 'Метаописание бренда',
    ogTitle: 'Бренд для соцсетей',
    ogDescription: 'Описание бренда для соцсетей',
    ogImage: 'https://media.example/seo-brand.webp',
    robots: 'noindex,follow',
  },
  {
    path: '/catalog?category=tile',
    canonical: '/delivery',
    socialUrl: '/catalog',
    title: 'SEO категории',
    description: 'Метаописание категории',
    ogTitle: 'SEO категории',
    ogDescription: 'Метаописание категории',
    ogImage: `${site}/images/page-intro/about.webp`,
    robots: 'noindex,follow',
  },
] as const

function headTags(html: string) {
  const head = html.split('</head>')[0]
  return head.match(
    /<title>.*?<\/title>|<meta [^>]+>|<link rel="canonical"[^>]+>/g,
  )
}

for (const page of pages) {
  test(`renders managed metadata in SSR head for ${page.path}`, async ({
    request,
  }) => {
    const response = await request.get(page.path)
    expect(response.status()).toBe(200)
    const head = headTags(await response.text())
    expect(head).toContain(`<title>${page.title}</title>`)
    expect(head).toContain(
      `<meta name="description" content="${page.description}">`,
    )
    expect(head).toContain(
      `<meta property="og:title" content="${page.ogTitle}">`,
    )
    expect(head).toContain(
      `<meta property="og:description" content="${page.ogDescription}">`,
    )
    expect(head).toContain(
      `<meta property="og:image" content="${page.ogImage}">`,
    )
    expect(
      head?.filter((tag) => tag.startsWith('<link rel="canonical"')),
    ).toEqual([`<link rel="canonical" href="${site}${page.canonical}">`])
    expect(head).toContain(
      `<meta property="og:url" content="${site}${page.socialUrl}">`,
    )
    expect(head).toContain(`<meta name="robots" content="${page.robots}">`)
  })
}

test('keeps existing fallbacks on unrelated or unmanaged routes', async ({
  request,
}) => {
  for (const [path, title, canonical] of [
    [
      '/products/product-2?utm_source=ad',
      'Керамогранит Светлый — AgatCeramic',
      '/products/product-2',
    ],
    ['/catalog', 'Каталог материалов', '/catalog'],
    ['/catalog?category=bath', 'Каталог материалов', '/category/bath'],
    [
      '/collection/atlas/stone?category=tile',
      'Камень Atlas — Atlas — AgatCeramic',
      '/collection/atlas/stone',
    ],
  ]) {
    const response = await request.get(path)
    expect(response.status()).toBe(200)
    const head = headTags(await response.text())
    expect(head).toContain(`<title>${title}</title>`)
    expect(head).toContain(`<link rel="canonical" href="${site}${canonical}">`)
    expect(head?.join('')).not.toContain('unsafe.webp')
  }
})

test('updates metadata on category navigation without retaining the previous category image', async ({
  page,
}) => {
  await page.goto('/catalog?category=tile')
  await expect(page).toHaveTitle('SEO категории')
  const canonical = page.locator('link[rel="canonical"]')
  await expect(canonical).toHaveAttribute('href', `${site}/delivery`)
  const categories = page.getByRole('navigation', {
    name: 'Категории каталога',
  })
  await categories
    .getByRole('button', { name: 'Сантехника', exact: true })
    .click()
  await categories.getByRole('link', { name: 'Ванны', exact: true }).click()
  await expect(page).toHaveURL(/category=bath/)
  await expect(page).toHaveTitle('Каталог материалов')
  await expect(canonical).toHaveAttribute('href', `${site}/category/bath`)
  await expect(page.locator('meta[property="og:image"]')).toHaveCount(0)
})

test('sitemap omits alternate product and brand sources and keeps independently listed targets', async ({
  request,
}) => {
  const response = await request.get('/sitemap.xml')
  expect(response.status()).toBe(200)
  const xml = await response.text()
  for (const path of [
    '/products/product-2',
    '/brand/beta',
    '/products/invalid-target',
  ]) {
    expect(xml.split(`<loc>${site}${path}</loc>`)).toHaveLength(2)
  }
  for (const path of [
    '/products/product-1',
    '/brand/atlas',
    '/products/unlisted-target',
    '/unlisted-target',
  ]) {
    expect(xml).not.toContain(`<loc>${site}${path}</loc>`)
  }
  expect(xml).not.toContain('external.example')
})

test('an unavailable catalog listing emits no canonical', async ({
  request,
}) => {
  await request.get('http://127.0.0.1:8015/__scenario?name=standalone-error')
  const response = await request.get('/brand/atlas')
  expect(response.status()).toBe(503)
  const head = headTags(await response.text())?.join('')
  expect(head).toContain('<meta name="robots" content="noindex,follow">')
  expect(head).not.toContain('rel="canonical"')
})

test('robots overrides apply to the primary catalog pages and exclude only noindex from sitemap', async ({
  request,
}) => {
  await request.get(
    'http://127.0.0.1:8015/__scenario?name=standalone-managed-robots',
  )
  for (const [path, robots, status = 200] of [
    ['/products/product-1', 'noindex,follow'],
    ['/products/product-2', 'index,follow'],
    ['/products/missing', 'noindex,follow', 404],
    ['/brand/atlas', 'index,nofollow'],
    ['/brand/atlas?category=tile', 'noindex,follow'],
    ['/brand/beta', 'noindex,nofollow'],
    ['/category/tile', 'noindex,nofollow'],
    ['/category/bath', 'index,follow'],
    ['/category/bath?page=2', 'noindex,follow'],
    ['/catalog?category=tile', 'noindex,follow'],
  ] as const) {
    const response = await request.get(path)
    expect(response.status(), path).toBe(status)
    expect(
      headTags(await response.text())?.filter((tag) =>
        tag.startsWith('<meta name="robots"'),
      ),
      path,
    ).toEqual([`<meta name="robots" content="${robots}">`])
  }

  const sitemap = await request.get('/sitemap.xml')
  expect(sitemap.status()).toBe(200)
  const xml = await sitemap.text()
  for (const path of ['/products/product-1', '/brand/beta', '/category/tile'])
    expect(xml).not.toContain(`<loc>${site}${path}</loc>`)
  for (const path of ['/products/product-2', '/brand/atlas', '/category/bath'])
    expect(xml).toContain(`<loc>${site}${path}</loc>`)
})
