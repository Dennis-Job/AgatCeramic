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
    canonical: '/products/product-1',
    title: 'SEO товара',
    description: 'Метаописание товара',
    ogTitle: 'Товар для соцсетей',
    ogDescription: 'Описание товара для соцсетей',
    ogImage: 'http://127.0.0.1:8015/storage/seo-product.webp',
    robots: 'index,follow',
  },
  {
    path: '/brand/atlas?category=tile',
    canonical: '/brand/atlas',
    title: 'SEO бренда',
    description: 'Метаописание бренда',
    ogTitle: 'Бренд для соцсетей',
    ogDescription: 'Описание бренда для соцсетей',
    ogImage: 'https://media.example/seo-brand.webp',
    robots: 'noindex,follow',
  },
  {
    path: '/catalog?category=tile',
    canonical: '/catalog',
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
    expect(head).toContain(
      `<link rel="canonical" href="${site}${page.canonical}">`,
    )
    expect(head).toContain(`<meta name="robots" content="${page.robots}">`)
  })
}

test('keeps existing fallbacks on unrelated or unmanaged routes', async ({
  request,
}) => {
  for (const [path, title] of [
    ['/products/product-2', 'Керамогранит Светлый — AgatCeramic'],
    ['/catalog', 'Каталог материалов'],
    ['/catalog?category=bath', 'Каталог материалов'],
    [
      '/collection/atlas/stone?category=tile',
      'Камень Atlas — Atlas — AgatCeramic',
    ],
  ]) {
    const response = await request.get(path)
    expect(response.status()).toBe(200)
    const head = headTags(await response.text())
    expect(head).toContain(`<title>${title}</title>`)
    expect(head?.join('')).not.toContain('unsafe.webp')
  }
})

test('updates metadata on category navigation without retaining the previous category image', async ({
  page,
}) => {
  await page.goto('/catalog?category=tile')
  await expect(page).toHaveTitle('SEO категории')
  const categories = page.getByRole('navigation', {
    name: 'Категории каталога',
  })
  await categories
    .getByRole('button', { name: 'Сантехника', exact: true })
    .click()
  await categories.getByRole('link', { name: 'Ванны', exact: true }).click()
  await expect(page).toHaveURL(/category=bath/)
  await expect(page).toHaveTitle('Каталог материалов')
  await expect(page.locator('meta[property="og:image"]')).toHaveCount(0)
})
