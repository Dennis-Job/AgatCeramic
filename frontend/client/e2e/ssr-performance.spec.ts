import { expect, test, type APIRequestContext } from '@playwright/test'

const mockOrigin = 'http://127.0.0.1:8015'

async function apiRequests(
  request: APIRequestContext,
  params?: Record<string, string>,
): Promise<string[]> {
  const response = await request.get(`${mockOrigin}/__ssr-performance`, {
    params,
  })
  expect(response.ok()).toBe(true)
  return response.json()
}

test.beforeEach(async ({ request }) => {
  await request.get(`${mockOrigin}/__scenario?name=default`)
})

test('SSR starts seller contacts with appearance and lets the page load while contacts are pending', async ({
  request,
}) => {
  await apiRequests(request, { hold: 'site-appearance,site-settings' })
  const rendered = request.get('/')
  try {
    await expect
      .poll(() => apiRequests(request))
      .toEqual(expect.arrayContaining(['site-appearance', 'site-settings']))
    await apiRequests(request, { release: 'site-appearance' })
    await expect.poll(() => apiRequests(request)).toContain('home-page')
  } finally {
    await apiRequests(request, { release: 'site-appearance' })
    await apiRequests(request, { release: 'site-settings' })
    await rendered
  }
  const response = await rendered
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain('mailto:shop@example.test')
  expect(html).toContain('application/ld+json')
})

test('SSR starts stores while seller contacts are pending and fetches seller contacts once per page', async ({
  request,
}) => {
  await apiRequests(request, { hold: 'site-settings' })
  const rendered = request.get('/contacts')
  try {
    await expect.poll(() => apiRequests(request)).toContain('stores')
  } finally {
    await apiRequests(request, { release: 'site-settings' })
    await rendered
  }
  const response = await rendered
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain('Тестовый продавец')
  expect(html).toContain('Магазин 2')
  expect(
    (await apiRequests(request)).filter((path) => path === 'site-settings'),
  ).toHaveLength(1)

  const cooperation = await request.get('/cooperation')
  expect(cooperation.ok()).toBe(true)
  expect(await cooperation.text()).toContain('mailto:partners@example.test')
  expect(
    (await apiRequests(request)).filter((path) => path === 'site-settings'),
  ).toHaveLength(2)
})

test('parallel sitemap requests share one scan and later requests read current data', async ({
  request,
}) => {
  await apiRequests(request, { hold: 'pages' })
  const responses = Promise.all([
    request.get('/sitemap.xml'),
    request.get('/sitemap.xml'),
  ])
  try {
    await expect.poll(() => apiRequests(request)).toContain('pages')
  } finally {
    await apiRequests(request, { release: 'pages' })
  }
  const [first, second] = await responses
  expect(first.status()).toBe(200)
  expect(second.status()).toBe(200)
  expect(second.headers()['cache-control']).toContain('no-store')
  expect(await second.text()).toBe(await first.text())
  const scan = await apiRequests(request)
  expect(scan.filter((path) => path === 'pages')).toHaveLength(2)

  expect((await request.get('/sitemap.xml')).status()).toBe(200)
  expect(await apiRequests(request)).toEqual([...scan, ...scan])
})
