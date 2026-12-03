import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { App } from 'vue'

const api = 'http://127.0.0.1:8015'

test.beforeEach(async ({ request }) => {
  await request.get(api + '/__scenario?name=default')
})

test('unknown paths render a branded SSR 404 and the catalog link works without JavaScript', async ({
  browser,
  request,
}) => {
  const path = '/section-that-does-not-exist/unknown-page'
  const response = await request.get(path, { headers: { Accept: 'text/html' } })
  expect(response.status()).toBe(404)
  expect(await response.text()).toContain('Страница не найдена')

  const context = await browser.newContext({ javaScriptEnabled: false })
  try {
    const page = await context.newPage()
    await page.goto(new URL(path, response.url()).href)
    await expect(
      page.getByRole('banner').getByText('AGATCERAMIC'),
    ).toBeVisible()
    await expect(page.getByRole('main').getByText('Ошибка 404')).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Страница не найдена',
    )
    await expect(page.locator('meta[name=robots]')).toHaveAttribute(
      'content',
      'noindex,follow',
    )
    await page.keyboard.press('Tab')
    await expect(page.getByRole('banner').getByRole('link')).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(
      page.getByRole('main').getByRole('link', { name: 'Перейти в каталог' }),
    ).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/catalog$/)
  } finally {
    await context.close()
  }
})

test('a fatal 500 renders safe copy and reloads the current page on retry', async ({
  page,
}, testInfo) => {
  await page.goto('/?source=error-test')
  await page.waitForFunction(() => {
    const root = document.querySelector<HTMLElement & { __vue_app__?: App }>(
      '#__nuxt',
    )
    return Boolean(root?.__vue_app__?.config.globalProperties.$nuxt)
  })
  await page.evaluate(() => {
    const root = document.querySelector<HTMLElement & { __vue_app__?: App }>(
      '#__nuxt',
    )
    const nuxt = root?.__vue_app__?.config.globalProperties.$nuxt
    nuxt.payload.error = {
      statusCode: 500,
      message: 'internal-error-example',
      fatal: true,
    }
  })
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { level: 1 })).toHaveText(
    'Произошла ошибка на сайте',
  )
  await expect(main.getByText('Ошибка 500')).toBeVisible()
  await expect(main.getByText('internal-error-example')).toHaveCount(0)
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await page.screenshot({
      path: testInfo.outputPath(`client-500-${width}.png`),
      fullPage: true,
    })
  }
  const navigation = page.waitForRequest(
    (request) => request.isNavigationRequest() && request.url() === page.url(),
  )
  const retry = main.getByRole('button', { name: 'Повторить загрузку' })
  await retry.focus()
  await page.keyboard.press('Enter')
  await navigation
  await expect(main.getByText('Ошибка 500')).toHaveCount(0)
  await expect(page).toHaveURL(/\?source=error-test$/)
})

test('missing public resources share the same 404 presentation', async ({
  page,
}) => {
  const routes = [
    ['/draft-only', 'Страница не опубликована'],
    ['/products/not-published', 'Товар не найден'],
    ['/brand/not-published', 'Бренд не найден'],
    ['/category/not-published', 'Категория не найдена'],
    ['/collection/atlas/missing', 'Коллекция не найдена'],
  ] as const

  for (const [path, title] of routes) {
    const response = await page.goto(path)
    expect(response?.status()).toBe(404)
    const main = page.getByRole('main')
    await expect(main.getByText('Ошибка 404')).toBeVisible()
    await expect(main.getByRole('heading', { level: 1 })).toHaveText(title)
    await expect(
      main.getByRole('link', { name: 'Перейти в каталог' }),
    ).toHaveAttribute('href', '/catalog')
    await expect(page.locator('meta[name=robots]')).toHaveAttribute(
      'content',
      'noindex,follow',
    )
  }
})

test('fatal and recoverable error pages are responsive and accessible', async ({
  page,
  request,
}, testInfo) => {
  await request.get(api + '/__scenario?name=product-error')
  const screens = [
    ['/unavailable/unknown-page', 404, 'Страница не найдена'],
    ['/products/product-1', 503, 'Не удалось загрузить товар'],
  ] as const

  for (const [path, status, title] of screens) {
    const hydrationWarnings: string[] = []
    const onConsole = (message: { text: () => string }) => {
      if (/hydrat/i.test(message.text())) hydrationWarnings.push(message.text())
    }
    page.on('console', onConsole)

    for (const width of [320, 640, 768, 1024, 1280]) {
      await page.setViewportSize({ width, height: 900 })
      const response = await page.goto(path)
      expect(response?.status()).toBe(status)
      const main = page.getByRole('main')
      await expect(main.getByRole('heading', { level: 1 })).toHaveText(title)
      await expect(main.getByText(`Ошибка ${status}`)).toBeVisible()
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true)
      expect(
        (await new AxeBuilder({ page }).include('main').analyze()).violations,
      ).toEqual([])
      if (width === 320 || width === 1280) {
        await page.screenshot({
          path: testInfo.outputPath(`client-${status}-${width}.png`),
          fullPage: true,
        })
      }
    }
    page.off('console', onConsole)
    expect(hydrationWarnings).toEqual([])
  }

  await request.get(api + '/__scenario?name=default')
  await page.getByRole('button', { name: 'Повторить загрузку' }).click()
  await expect(page.getByRole('main').getByText('Ошибка 503')).toHaveCount(0)
  await expect(page).toHaveURL(/\/products\/product-1$/)
})
