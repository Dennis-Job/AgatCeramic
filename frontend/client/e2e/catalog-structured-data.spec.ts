import { expect, test, type APIRequestContext } from '@playwright/test'
import { selectChoice } from './helpers/selectChoice'

const site = 'https://agatceramic.example'

async function scenario(request: APIRequestContext, name: string) {
  const response = await request.get(
    `http://127.0.0.1:8015/__scenario?name=${name}`,
  )
  expect(response.ok()).toBe(true)
}

function structuredData(html: string): Record<string, unknown>[] {
  const head = html.split('</head>')[0]!
  return Array.from(
    head.matchAll(
      /<script\b[^>]*\btype="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g,
    ),
    ([, json]) => JSON.parse(json!),
  ).flat()
}

test('SSR product markup carries the visible price, unit, image and breadcrumb trail', async ({
  request,
}) => {
  await scenario(request, 'product-not-sale')
  const response = await request.get('/products/product-1?utm_source=ad')
  expect(response.status()).toBe(200)
  expect(structuredData(await response.text())).toMatchObject([
    {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: 'Керамогранит с длинным русским названием 1',
      sku: 'TEST-1',
      url: `${site}/products/product-1`,
      description: 'Описание из API',
      image: [
        `${site}/images/home/hero-porcelain.webp`,
        `${site}/images/home/category-porcelain.webp`,
        `${site}/images/home/materials.webp`,
      ],
      brand: { '@type': 'Brand', name: 'Тестовый бренд' },
      offers: {
        '@type': 'Offer',
        price: '1234.50',
        priceCurrency: 'RUB',
        availability: 'https://schema.org/InStock',
        url: `${site}/products/product-1`,
        priceSpecification: {
          '@type': 'UnitPriceSpecification',
          price: '1234.50',
          priceCurrency: 'RUB',
          referenceQuantity: {
            '@type': 'QuantitativeValue',
            value: 1,
            unitText: 'м²',
          },
        },
      },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Главная', item: `${site}/` },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Керамогранит',
          item: `${site}/category/porcelain`,
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: 'Керамогранит с длинным русским названием 1',
          item: `${site}/products/product-1`,
        },
      ],
    },
  ])
})

test('SSR product markup preserves zero prices and escapes script-ending text', async ({
  request,
}) => {
  await scenario(request, 'product-structured-data')
  const html = await (await request.get('/products/product-3')).text()
  expect(html).not.toContain('<script id="structured-data-leak">')
  expect(structuredData(html)[0]).toMatchObject({
    '@type': 'Product',
    description:
      'Текст </script><script id="structured-data-leak">данные</script>',
    offers: {
      price: '0.00',
      availability: 'https://schema.org/OutOfStock',
      priceSpecification: { referenceQuantity: { unitText: 'кг' } },
    },
  })

  await scenario(request, 'product-empty')
  const [unpriced] = structuredData(
    await (await request.get('/products/product-1')).text(),
  )
  expect(unpriced).toMatchObject({ '@type': 'Product', sku: 'TEST-1' })
  for (const key of ['offers', 'image', 'description']) {
    expect(unpriced).not.toHaveProperty(key)
  }
})

test('SSR listing markup describes only the ordered products rendered for that scope', async ({
  request,
}) => {
  const listings = [
    {
      path: '/catalog',
      mode: 'standalone-base',
      name: 'Каталог материалов',
      last: 24,
    },
    {
      path: '/category/materials',
      mode: 'standalone-category-pages',
      name: 'Материалы',
      last: 2,
    },
    {
      path: '/brand/atlas',
      mode: 'standalone-brand-scope',
      name: 'Atlas',
      last: 3,
    },
    {
      path: '/collection/atlas/stone',
      mode: 'standalone-collection-scope',
      name: 'Stone',
      last: 3,
    },
  ]
  for (const { path, mode, name, last } of listings) {
    await scenario(request, mode)
    const response = await request.get(path)
    expect(response.status(), path).toBe(200)
    const html = await response.text()
    const productLinks = Array.from(
      html.matchAll(/<h3\b[^>]*>\s*<a\b[^>]*\bhref="(\/products\/[^"]+)"/g),
      ([, href]) => new URL(href!, site).href,
    )
    expect(productLinks, path).toEqual(
      Array.from(
        { length: last },
        (_, index) => `${site}/products/tile-${index + 1}`,
      ),
    )
    const [listing] = structuredData(html)
    expect(structuredData(html), path).toHaveLength(1)
    expect(listing, path).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name,
      url: `${site}${path}`,
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: Array.from({ length: last }, (_, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          url: productLinks[index],
          name:
            index === 2 && last === 3
              ? 'Мозаика 01'
              : `Плитка ${String(index + 1).padStart(2, '0')}`,
        })),
      },
    })
    if (path === '/brand/atlas') {
      expect(listing).toMatchObject({
        about: {
          '@type': 'Brand',
          name: 'Atlas',
          url: `${site}/brand/atlas`,
          logo: `${site}/images/page-intro/catalog-wide.webp`,
        },
      })
    }
  }

  await scenario(request, 'standalone-empty')
  const [emptyListing] = structuredData(
    await (await request.get('/catalog')).text(),
  )
  expect(emptyListing).toMatchObject({ '@type': 'CollectionPage' })
  expect(emptyListing).not.toHaveProperty('mainEntity')
})

test('catalog JSON-LD follows SSR indexing, canonical and response status', async ({
  request,
}) => {
  for (const [mode, path, status] of [
    ['standalone-base', '/catalog?page=2', 200],
    ['standalone-base', '/catalog?page=1&page=2', 422],
    ['standalone-base', '/brand/atlas?category=tile', 200],
    ['standalone-base', '/collection/atlas/stone?sort=price_asc', 200],
    ['standalone-base', '/preview/catalog', 200],
    ['standalone-noindex', '/catalog', 200],
    ['standalone-managed-seo', '/products/product-1', 200],
    ['standalone-managed-seo', '/brand/atlas', 200],
    ['standalone-category-pages-managed', '/category/mosaic', 200],
    ['standalone-managed-robots', '/products/product-1', 200],
    ['standalone-managed-robots', '/category/tile', 200],
    ['standalone-managed-robots', '/brand/beta', 200],
    ['default', '/products/missing', 404],
    ['default', '/category/missing', 404],
    ['product-error', '/products/product-1', 503],
    ['standalone-error', '/brand/atlas', 503],
  ] as const) {
    await scenario(request, mode)
    const response = await request.get(path)
    expect(response.status(), `${mode} ${path}`).toBe(status)
    expect(structuredData(await response.text()), `${mode} ${path}`).toEqual([])
  }

  await scenario(request, 'standalone-managed-robots')
  const html = await (await request.get('/brand/atlas')).text()
  expect(html).toContain('<meta name="robots" content="index,nofollow">')
  expect(structuredData(html)[0]).toMatchObject({ '@type': 'CollectionPage' })
})

test('catalog JSON-LD is stable after load more and follows client-side sorting', async ({
  page,
  request,
}) => {
  await scenario(request, 'standalone-default')
  await page.goto('/catalog')
  const schema = page.locator('head script[type="application/ld+json"]')
  await expect(schema).toHaveCount(1)
  const originalSchema = await schema.textContent()

  await page.getByRole('link', { name: 'Показать ещё 3' }).click()
  await expect(page.locator('.product-card')).toHaveCount(27)
  await expect(schema).toHaveJSProperty('textContent', originalSchema)

  const sorting = page.getByRole('combobox', { name: 'Сортировка' })
  await selectChoice(sorting, 'Цена по убыванию')
  await expect(page).toHaveURL(/sort=price_desc/)
  await expect(schema).toHaveCount(0)
  await selectChoice(sorting, 'Название А–Я')
  await expect(schema).toHaveJSProperty('textContent', originalSchema)
})
