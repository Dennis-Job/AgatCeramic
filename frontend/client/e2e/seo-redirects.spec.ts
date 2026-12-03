import { expect, test, type Page } from '@playwright/test'
import type { App } from 'vue'
import type { Router } from 'vue-router'

test.beforeEach(async ({ request }) => {
  await request.get('http://127.0.0.1:8015/__scenario?name=default')
})

const redirects = [
  ['/old-delivery', '/delivery'],
  ['/old-delivery.html', '/delivery'],
  ['/products/old-product', '/products/product-1'],
  ['/category/old-tile', '/category/tile'],
  ['/brand/old-atlas', '/brand/atlas'],
  ['/collection/old-atlas/old-stone', '/collection/atlas/stone'],
  ['/legacy/shop/tile', '/category/tile'],
  ['/legacy/old_tile.php', '/category/tile'],
] as const

for (const [source, target] of redirects) {
  test(`${source} sends one HTTP 301 to ${target}`, async ({ request }) => {
    const query = '?utm_source=archive&tag=a&tag=b'
    const response = await request.get(source + query, { maxRedirects: 0 })

    expect(response.status()).toBe(301)
    expect(response.headers().location).toBe(target + query)
    expect(response.headers()['cache-control']).toBe('no-store')
    expect(
      (await request.get(target + query, { maxRedirects: 0 })).status(),
    ).toBe(200)
  })
}

test('HEAD returns the permanent redirect without a response body', async ({
  request,
}) => {
  const response = await request.head('/products/old-product', {
    maxRedirects: 0,
  })
  expect(response.status()).toBe(301)
  expect(response.headers().location).toBe('/products/product-1')
  expect(await response.text()).toBe('')
})

test('a live public page keeps precedence over a redirect', async ({
  request,
}) => {
  for (const path of ['/products/product-1', '/about']) {
    const response = await request.get(path, { maxRedirects: 0 })
    expect(response.status()).toBe(200)
    expect(response.headers().location).toBeUndefined()
  }
})

test('unknown paths and unsafe or unavailable redirect results return 404', async ({
  request,
}) => {
  for (const path of [
    '/legacy/missing',
    '/legacy/unsafe',
    '/legacy/unavailable',
  ]) {
    const response = await request.get(path, { maxRedirects: 0 })
    expect(response.status()).toBe(404)
    expect(response.headers().location).toBeUndefined()
  }
})

test('navigation through a published link keeps query and fragment', async ({
  page,
  request,
}) => {
  await request.get(
    'http://127.0.0.1:8015/__scenario?name=seo-redirect-navigation',
  )
  await page.goto('/')
  await page.setViewportSize({ width: 320, height: 900 })
  await page.getByRole('button', { name: 'Открыть меню' }).click()
  const menu = page.getByRole('dialog', { name: 'Меню сайта' })
  await menu.getByRole('link', { name: 'Архив доставки' }).click()

  await expect(page).toHaveURL('/delivery?utm_source=menu#terms')
  await expect(
    page.getByRole('heading', { name: 'Доставка', exact: true }),
  ).toBeVisible()
})

async function navigateClient(page: Page, path: string) {
  await page.evaluate(async (location) => {
    const root = document.querySelector<HTMLElement & { __vue_app__?: App }>(
      '#__nuxt',
    )
    const router = root?.__vue_app__?.config.globalProperties.$router as
      Router | undefined
    if (!router) throw new Error('Nuxt router is unavailable')
    await router.push(location)
  }, path)
}

for (const target of ['/category/tile', null]) {
  test(`changing the query during a pending lookup keeps the ${target ? 'redirect' : '404'}`, async ({
    page,
  }) => {
    const source = '/legacy/shop/tile'
    let releaseLookup!: () => void
    const heldLookup = new Promise<void>((resolve) => {
      releaseLookup = resolve
    })
    await page.route('**/api/v1/seo/redirect?*', async (route) => {
      await heldLookup
      await route.fulfill({
        status: target ? 200 : 404,
        json: target ? { data: { target_path: target } } : {},
        headers: { 'Access-Control-Allow-Origin': '*' },
      })
    })
    await page.goto('/')
    await page.waitForFunction(() =>
      Boolean(
        document.querySelector<HTMLElement & { __vue_app__?: App }>('#__nuxt')
          ?.__vue_app__?.config.globalProperties.$router,
      ),
    )

    try {
      const lookup = page.waitForRequest('**/api/v1/seo/redirect?*')
      await navigateClient(page, source + '?tag=a')
      await lookup
      await navigateClient(page, source + '?tag=b#anchor')
    } finally {
      releaseLookup()
    }

    await expect(page).toHaveURL((target ?? source) + '?tag=b#anchor')
    await expect(
      page.getByRole('heading', {
        name: target ? 'Плитка' : 'Страница не найдена',
        exact: true,
      }),
    ).toBeVisible()
  })
}
