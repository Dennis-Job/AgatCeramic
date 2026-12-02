import { expect, test } from '@playwright/test'

const mockApi = 'http://127.0.0.1:8015'

test.beforeEach(async ({ request }) => {
  await request.get(`${mockApi}/__scenario?name=default`)
})

test('a high-density phone downloads a smaller hero image from server-rendered markup', async ({
  browser,
  request,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    javaScriptEnabled: false,
  })
  try {
    const page = await context.newPage()
    const heroRequests: string[] = []
    page.on('request', (entry) => {
      const { pathname } = new URL(entry.url())
      if (pathname.startsWith('/images/home/hero-porcelain'))
        heroRequests.push(pathname)
    })
    await page.goto('/')
    const hero = page.getByRole('img', { name: 'Керамогранит' })
    await expect(hero).toHaveAttribute('fetchpriority', 'high')
    const selected = await hero.evaluate((element: HTMLImageElement) => ({
      path: new URL(element.currentSrc).pathname,
      loaded: element.complete && element.naturalWidth > 0,
    }))
    expect(selected.loaded).toBe(true)
    expect(selected.path).toBe('/images/home/hero-porcelain-1024.webp')
    expect(heroRequests).toEqual([selected.path])

    const original = await request.get('/images/home/hero-porcelain.webp')
    const resized = await request.get(selected.path)
    expect(resized.ok()).toBe(true)
    expect((await resized.body()).length).toBeLessThan(
      (await original.body()).length * 0.8,
    )
  } finally {
    await context.close()
  }
})

test('a CMS slider after text defers its image while the intro keeps high priority', async ({
  page,
  request,
}) => {
  await request.get(`${mockApi}/__scenario?name=intro-later-hero`)
  await page.goto('/about')

  await expect(page.locator('.page-intro img')).toHaveAttribute(
    'fetchpriority',
    'high',
  )
  const laterImage = page.locator('.hero img')
  await expect(laterImage).toHaveAttribute('loading', 'lazy')
  await expect(laterImage).not.toHaveAttribute('fetchpriority', 'high')
  await laterImage.scrollIntoViewIfNeeded()
  await expect
    .poll(() => laterImage.evaluate((image) => image.naturalWidth))
    .toBeGreaterThan(0)
})

test('a configured block with no items leaves the first visible hero at high priority', async ({
  page,
  request,
}) => {
  await request.get(`${mockApi}/__scenario?name=hero-after-empty-materials`)
  await page.goto('/')

  const hero = page.getByRole('img', { name: 'Керамогранит' })
  await expect(hero).toHaveAttribute('fetchpriority', 'high')
  await expect(hero).not.toHaveAttribute('loading', 'lazy')
})
