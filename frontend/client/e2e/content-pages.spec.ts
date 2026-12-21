import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test.beforeEach(async ({ request }) => {
  await request.get('http://127.0.0.1:8015/__scenario?name=default')
})

test('contacts show the store photo and hours in SSR and open one map on demand', async ({
  page,
  request,
}, testInfo) => {
  await request.get('http://127.0.0.1:8015/__scenario?name=store-maps')
  const html = await (await request.get('/contacts')).text()
  expect(html).toContain('Вход в магазин')
  expect(html).toContain('09:00–18:00')
  expect(html).not.toContain('<iframe')
  const mapRequests: string[] = []
  await page.route(
    /^https:\/\/(api-maps\.yandex\.ru|platform\.2gis\.ru|www\.google\.com)\//,
    (route) => {
      mapRequests.push(new URL(route.request().url()).hostname)
      return route.fulfill({
        body: '<!doctype html><html lang="ru"><head><title>Карта</title></head><body><main><h1>Карта</h1></main></body></html>',
        contentType: 'text/html; charset=utf-8',
      })
    },
  )
  const issues: string[] = []
  page.on('console', (message) => {
    if (/hydration/i.test(message.text())) issues.push(message.text())
  })
  page.on('pageerror', (error) => issues.push(error.message))
  await page.goto('/contacts')
  const photo = page.getByRole('img', { name: 'Вход в магазин' })
  await expect(photo).toBeVisible()
  await expect
    .poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0)
  const group = page.getByRole('group', { name: 'Карты магазина «Магазин 1»' })
  const firstStore = page.getByRole('article').filter({
    has: page.getByRole('heading', { name: 'Магазин 1' }),
  })
  await expect(
    page.getByRole('group', { name: 'Карты магазина «Магазин 2»' }),
  ).toHaveCount(0)
  expect(mapRequests).toEqual([])
  for (const [label, host] of [
    ['Яндекс Карты', 'api-maps.yandex.ru'],
    ['2ГИС', 'platform.2gis.ru'],
    ['Google Maps', 'www.google.com'],
  ] as const) {
    const option = group.getByRole('button', { name: label })
    await option.focus()
    await option.press('Enter')
    await expect(option).toHaveAttribute('aria-pressed', 'true')
    const frames = page.locator('.store-map-frame')
    await expect(frames).toHaveCount(1)
    await expect(frames).toHaveAttribute('title', `${label} — Магазин 1`)
    await expect.poll(() => mapRequests.at(-1)).toBe(host)
  }
  for (const width of [320, 640, 768, 900, 901, 1024, 1224, 1280, 1920, 2560]) {
    await page.setViewportSize({ width, height: 900 })
    const {
      first,
      second,
      details,
      secondDetails,
      contents,
      containerContent,
      picture,
    } = await page.locator('.stores').evaluate(async (stores) => {
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      )
      const [first, second] = stores.querySelectorAll('article')
      const container = stores.parentElement!.querySelector('.container')!
      const containerBox = container.getBoundingClientRect()
      const containerStyle = getComputedStyle(container)
      const bounds = (element: Element) => {
        const { x, y, width, height } = element.getBoundingClientRect()
        return { x, y, width, height }
      }
      return {
        first: bounds(first),
        second: bounds(second),
        details: bounds(first.querySelector('.media-split__copy')!),
        secondDetails: bounds(second.querySelector('.media-split__copy')!),
        contents: [...stores.querySelectorAll('.store-details')].map(bounds),
        containerContent: {
          left: containerBox.left + parseFloat(containerStyle.paddingLeft),
          right: containerBox.right - parseFloat(containerStyle.paddingRight),
        },
        picture: bounds(first.querySelector('img')!),
      }
    })
    expect(second.y).toBeGreaterThan(first.y + first.height)
    expect(second.x).toBe(first.x)
    expect(second.width).toBe(first.width)
    expect(secondDetails.width).toBe(second.width)
    expect(first.x).toBeCloseTo(containerContent.left)
    expect(first.x + first.width).toBeCloseTo(containerContent.right)
    for (const content of contents) {
      expect(content.width).toBeLessThanOrEqual(480)
    }
    if (width >= 1920) {
      expect(contents[1].width).toBe(480)
    }
    if (width <= 900) {
      expect(picture.x).toBe(details.x)
      expect(picture.width).toBe(details.width)
      expect(picture.y).toBeCloseTo(details.y + details.height)
    } else {
      expect(picture.y).toBe(details.y)
      expect(picture.x).toBeCloseTo(details.x + details.width)
      expect(picture.width).toBeCloseTo(details.width)
      expect(picture.height).toBe(details.height)
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
    if (width === 320 || width === 1280) {
      await firstStore.screenshot({
        path: testInfo.outputPath(`store-map-${width}.png`),
      })
    }
  }
  expect(
    (await new AxeBuilder({ page }).exclude('.store-map-frame').analyze())
      .violations,
  ).toEqual([])
  await group.getByRole('button', { name: 'Google Maps' }).click()
  await expect(page.locator('.store-map-frame')).toHaveCount(0)
  expect(mapRequests).toHaveLength(3)

  await page.route('**/images/home/category-porcelain.webp', (route) =>
    route.abort(),
  )
  await page.reload()
  await firstStore.scrollIntoViewIfNeeded()
  await expect(photo).toHaveCount(0)
  expect(
    (await firstStore.locator('.media-split__copy').boundingBox())!.width,
  ).toBe((await firstStore.boundingBox())!.width)
  expect(issues).toEqual([])
})

test('published content and SEO are in SSR HTML; blocks preserve order and escape HTML', async ({
  page,
  request,
}) => {
  for (const route of ['/', '/contacts', '/about', '/catalog']) {
    const response = await request.get(route)
    expect(response.status()).toBe(200)
    const html = await response.text()
    expect(html).toContain('rel="canonical"')
    expect(html).toContain('application/ld+json')
    expect(html).toContain('property="og:title"')
  }
  expect(await (await request.get('/contacts')).text()).toContain('Магазин 2')
  expect(await (await request.get('/catalog')).text()).toContain(
    'Керамогранит с длинным русским названием 1',
  )
  const issues: string[] = []
  page.on('console', (message) => {
    if (/hydration/i.test(message.text())) issues.push(message.text())
  })
  page.on('pageerror', (error) => issues.push(error.message))
  await page.goto('/about')
  const headings = await page.locator('main h2').allTextContents()
  expect(headings).toEqual([
    'Второй блок поставлен первым',
    'Первый блок поставлен вторым',
  ])
  await expect(page.getByText('Скрытый блок')).toHaveCount(0)
  await expect(
    page.getByText('Текст из API <script>window.unsafe = true</script>'),
  ).toBeVisible()
  expect(issues).toEqual([])
})

test('formatted text blocks preserve formatting in public SSR and saved preview', async ({
  context,
  page,
  request,
}, testInfo) => {
  await request.get('http://127.0.0.1:8015/__scenario?name=formatted-page-text')
  const html = await (await request.get('/about')).text()
  expect(html).toMatch(/<strong[^>]*>Оплата при получении<\/strong>/)
  expect(html).not.toContain('Условия из черновика')
  const previewHtml = await (await request.get('/preview/about')).text()
  expect(previewHtml).not.toContain('Условия из черновика')

  const hydrationErrors: string[] = []
  page.on('console', (message) => {
    if (/hydration/i.test(message.text())) hydrationErrors.push(message.text())
  })
  page.on('pageerror', (error) => hydrationErrors.push(error.message))
  await context.addCookies([
    {
      name: 'preview_test_session',
      value: 'employee',
      url: 'http://127.0.0.1:8015',
      sameSite: 'Lax',
    },
  ])
  for (const [route, heading] of [
    ['/about', 'Опубликованные условия'],
    ['/preview/about', 'Условия из черновика'],
  ] as const) {
    await page.goto(route)
    const block = page.locator('.ui-formatted-text')
    await expect(
      block.getByRole('heading', { name: heading, level: 3 }),
    ).toHaveCSS('text-align', 'right')
    await expect(block.getByRole('listitem').locator('strong')).toHaveText(
      'Оплата при получении',
    )
    const link = block.getByRole('link', { name: 'Контакты магазина' })
    await expect(link).toHaveAttribute('href', '/contacts')
    for (const width of [320, 640, 768, 1024, 1280]) {
      await page.setViewportSize({ width, height: 900 })
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true)
      await block.screenshot({
        path: testInfo.outputPath(
          `${route === '/about' ? 'public' : 'preview'}-text-block-${width}.png`,
        ),
      })
    }
    await link.focus()
    await expect(link).toBeFocused()
    expect(
      (await new AxeBuilder({ page }).include('.ui-formatted-text').analyze())
        .violations,
    ).toEqual([])
  }
  expect(hydrationErrors).toEqual([])
})

test('accordion content renders in SSR and opens from the keyboard in public and preview', async ({
  baseURL,
  browser,
  context,
  page,
  request,
}) => {
  await request.get('http://127.0.0.1:8015/__scenario?name=accordion-page')
  const html = await (await request.get('/about')).text()
  expect(html).toMatch(/<details[^>]*><summary[^>]*>/)
  expect(html).toMatch(/<strong[^>]*>Оплата при получении<\/strong>/)
  expect(html).not.toContain('Условия из черновика')

  const noJs = await browser.newContext({ baseURL, javaScriptEnabled: false })
  try {
    const publicPage = await noJs.newPage()
    await publicPage.goto('/about')
    await publicPage.locator('.accordion summary').first().press('Enter')
    await expect(publicPage.getByText('Оплата при получении')).toBeVisible()
  } finally {
    await noJs.close()
  }

  const issues: string[] = []
  page.on('console', (message) => {
    if (/hydration/i.test(message.text())) issues.push(message.text())
  })
  page.on('pageerror', (error) => issues.push(error.message))
  await context.addCookies([
    {
      name: 'preview_test_session',
      value: 'employee',
      url: 'http://127.0.0.1:8015',
      sameSite: 'Lax',
    },
  ])
  for (const [route, heading] of [
    ['/about', 'Опубликованные условия'],
    ['/preview/about', 'Условия из черновика'],
  ] as const) {
    await page.goto(route)
    const accordion = page.getByRole('region', {
      name: 'Документы для покупателей',
    })
    const first = accordion.locator('summary').first()
    const second = accordion.locator('summary').last()
    const sectionText = accordion.getByRole('heading', { name: heading })
    await expect(sectionText).toBeHidden()
    await first.focus()
    await first.press('Enter')
    await expect(first).toBeFocused()
    await expect(sectionText).toBeVisible()
    await first.press('Tab')
    const contacts = accordion.getByRole('link', { name: 'Контакты магазина' })
    await expect(contacts).toBeFocused()
    await expect(contacts).toHaveAttribute('href', '/contacts')
    await second.press('Space')
    await expect(accordion.getByText('Текст второго раздела')).toBeVisible()
    await expect(sectionText).toBeVisible()
    for (const width of [320, 640, 768, 1024, 1280]) {
      await page.setViewportSize({ width, height: 900 })
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true)
      await accordion.screenshot({
        path: test
          .info()
          .outputPath(
            `accordion-${route === '/about' ? 'public' : 'preview'}-${width}.png`,
          ),
      })
    }
    expect(
      (await new AxeBuilder({ page }).include('.accordion').analyze())
        .violations,
    ).toEqual([])
    await first.press('Enter')
    await expect(sectionText).toBeHidden()
    await expect(accordion.getByText('Текст второго раздела')).toBeVisible()
  }
  expect(issues).toEqual([])
})

test('accordion animates both directions and reverses during a rapid toggle', async ({
  page,
  request,
}) => {
  await request.get('http://127.0.0.1:8015/__scenario?name=accordion-page')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/about')
  await page.evaluate(() => document.fonts.ready)

  await expect(page.locator('.accordion')).toHaveClass(/accordion--enhanced/)
  const details = page.locator('.accordion details').first()
  const sizes = await details.evaluate(async (panel) => {
    const summary = panel.querySelector('summary')!
    const height = () => panel.getBoundingClientRect().height
    const frame = () =>
      new Promise<number>((resolve) => requestAnimationFrame(resolve))
    const sample = async () => {
      const heights: number[] = []
      for (let index = 0; index < 5; index++) {
        await frame()
        heights.push(height())
      }
      return heights
    }
    const settle = () => new Promise((resolve) => setTimeout(resolve, 450))

    await frame()
    const collapsed = height()
    summary.click()
    const openingHeights = await sample()
    await settle()
    const expanded = height()

    summary.click()
    const closingHeights = await sample()
    summary.click()
    await settle()

    return {
      collapsed,
      openingHeights,
      expanded,
      closingHeights,
      reopened: height(),
    }
  })
  const isIntermediate = (height: number) =>
    height > sizes.collapsed && height < sizes.expanded
  expect(sizes.openingHeights.some(isIntermediate)).toBe(true)
  expect(sizes.closingHeights.some(isIntermediate)).toBe(true)
  expect(sizes.reopened).toBe(sizes.expanded)

  const first = details.locator('summary')
  const next = page.locator('.accordion summary').nth(1)
  await first.press('Enter')
  await first.press('Tab')
  await expect(next).toBeFocused()
  await expect(details.locator('.accordion__panel')).not.toHaveAttribute(
    'inert',
  )
  await first.press('Enter')
  await expect(details).toHaveAttribute('open')

  await page.emulateMedia({ reducedMotion: 'reduce' })
  const reduced = await details.evaluate((panel) => {
    panel.querySelector('summary')!.click()
    return {
      height: panel.getBoundingClientRect().height,
      animations: panel.getAnimations({ subtree: true }).length,
    }
  })
  expect(reduced).toEqual({ height: sizes.collapsed, animations: 0 })
})

test('responsive routes, accessible states and navigation', async ({
  page,
}, testInfo) => {
  for (const route of ['/', '/contacts', '/about', '/catalog']) {
    await page.goto(route)
    for (const width of [320, 640, 768, 1024, 1280]) {
      await page.setViewportSize({ width, height: 900 })
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true)
      await expect(page.locator('main h1')).toHaveCount(1)
      await page.screenshot({
        path: testInfo.outputPath(
          `${route === '/' ? 'home' : route.slice(1)}-${width}.png`,
        ),
        fullPage: true,
      })
    }
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  }
  await page.setViewportSize({ width: 320, height: 900 })
  await page.getByRole('button', { name: 'Открыть меню' }).click()
  await expect(page.getByRole('dialog', { name: 'Меню сайта' })).toBeVisible()
  await page.getByRole('dialog').getByRole('link', { name: /О нас/ }).click()
  await expect(page).toHaveURL(/\/about$/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('global shell renders independently of an unpublished homepage and hydrates once', async ({
  page,
  request,
}) => {
  await request.get('http://127.0.0.1:8015/__scenario?name=missing')
  for (const route of ['/', '/contacts', '/about', '/catalog']) {
    const html = await (await request.get(route)).text()
    expect(html).toContain('Общее оформление сайта')
    expect(html).toContain('Материалы для дома')
  }
  let requests = 0
  const issues: string[] = []
  page.on('request', (req) => {
    if (req.url().includes('/site-appearance')) requests++
  })
  page.on('console', (message) => {
    if (/hydration/i.test(message.text())) issues.push(message.text())
  })
  page.on('pageerror', (error) => issues.push(error.message))
  await page.goto('/about')
  await expect(page.getByText('Общее оформление сайта')).toBeVisible()
  await page.getByRole('link', { name: 'Каталог', exact: true }).first().click()
  await expect(page).toHaveURL(/\/catalog$/)
  expect(requests).toBe(0)
  expect(issues).toEqual([])
})

test('global appearance failure retains usable navigation', async ({
  page,
  request,
}) => {
  await request.get('http://127.0.0.1:8015/__scenario?name=appearance-error')
  await page.goto('/about')
  await expect(page.locator('main h1')).toHaveText('О нас')
  await expect(
    page
      .getByRole('banner')
      .getByRole('link', { name: 'AgatCeramic — на главную' }),
  ).toBeVisible()
})

test('long Russian navigation and all sixteen links stay usable without page overflow', async ({
  page,
  request,
}, testInfo) => {
  for (const scenario of ['long-navigation', 'max-navigation']) {
    await request.get(`http://127.0.0.1:8015/__scenario?name=${scenario}`)
    await page.goto('/about')
    for (const width of [320, 640, 768, 1024, 1280]) {
      await page.setViewportSize({ width, height: 900 })
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true)
      if (width > 1024) {
        await expect(
          page.getByRole('button', { name: 'Открыть меню' }),
        ).toHaveCount(0)
        await expect(
          page
            .getByRole('navigation', { name: 'Основная навигация' })
            .getByRole('link'),
        ).toHaveCount(scenario === 'max-navigation' ? 16 : 4)
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual(
          [],
        )
        await page.screenshot({
          path: testInfo.outputPath(`${scenario}-${width}.png`),
          fullPage: true,
        })
        continue
      }
      await page.getByRole('button', { name: 'Открыть меню' }).click()
      const menu = page.getByRole('dialog', { name: 'Меню сайта' })
      await expect(
        menu
          .getByRole('navigation', { name: 'Мобильная навигация' })
          .getByRole('link'),
      ).toHaveCount(scenario === 'max-navigation' ? 16 : 4)
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true)
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
      await page.screenshot({
        path: testInfo.outputPath(`${scenario}-menu-${width}.png`),
        fullPage: true,
      })
      await page.keyboard.press('Escape')
      await expect(
        page.getByRole('button', { name: 'Открыть меню' }),
      ).toBeFocused()
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
      await page.screenshot({
        path: testInfo.outputPath(`${scenario}-${width}.png`),
        fullPage: true,
      })
    }
  }
})

test('catalog load more appends the next API page', async ({ page }) => {
  await page.goto('/catalog')
  await expect(page.getByText(/1.*234,50/)).toBeVisible()
  await page.getByRole('link', { name: /Показать ещё/ }).click()
  await expect(page).not.toHaveURL(/page=2/)
  await expect(
    page.getByRole('heading', {
      name: 'Керамогранит с длинным русским названием 2',
    }),
  ).toBeVisible()
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    'content',
    'index,follow',
  )
})

test('API failures, unpublished and empty pages have honest states and retry', async ({
  request,
  page,
}) => {
  await request.get('http://127.0.0.1:8015/__scenario?name=missing')
  expect((await request.get('/about')).status()).toBe(404)
  await page.goto('/about')
  await expect(page.getByText('Страница не опубликована')).toBeVisible()
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    'content',
    'noindex,follow',
  )
  await request.get('http://127.0.0.1:8015/__scenario?name=error')
  expect((await request.get('/about')).status()).toBe(503)
  await page.goto('/about')
  await expect(page.getByRole('alert')).toContainText(
    'Страница временно недоступна',
  )
  await request.get('http://127.0.0.1:8015/__scenario?name=default')
  await page.getByRole('button', { name: 'Повторить загрузку' }).click()
  await expect(
    page.getByRole('heading', { name: 'Второй блок поставлен первым' }),
  ).toBeVisible()
  await request.get('http://127.0.0.1:8015/__scenario?name=empty')
  await page.goto('/contacts')
  await expect(
    page.getByText('Контакты продавца пока не опубликованы.'),
  ).toBeVisible()
  await page.goto('/catalog')
  await expect(
    page.getByRole('heading', { name: 'По вашему запросу ничего не найдено' }),
  ).toBeVisible()
  await request.get('http://127.0.0.1:8015/__scenario?name=empty-page')
  await page.goto('/about')
  await expect(
    page.getByRole('heading', { name: 'Содержимое пока не добавлено' }),
  ).toBeVisible()
})

test('catalog and contacts errors can be retried independently', async ({
  request,
  page,
}) => {
  await request.get('http://127.0.0.1:8015/__scenario?name=catalog-error')
  await page.goto('/catalog')
  await expect(page.getByRole('alert')).toContainText(
    'Не удалось загрузить каталог',
  )
  await request.get('http://127.0.0.1:8015/__scenario?name=default')
  await page.getByRole('button', { name: 'Повторить загрузку' }).click()
  await expect(
    page.getByRole('heading', {
      name: 'Керамогранит с длинным русским названием 1',
    }),
  ).toBeVisible()
  await request.get('http://127.0.0.1:8015/__scenario?name=contacts-error')
  await page.goto('/contacts')
  await expect(page.getByRole('alert')).toHaveCount(2)
  await request.get('http://127.0.0.1:8015/__scenario?name=default')
  await page
    .getByRole('alert')
    .filter({ hasText: 'Реквизиты продавца' })
    .getByRole('button')
    .click()
  await expect(page.getByText('Тестовый продавец')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(1)
})

test('standalone categories have no dead action; long content wraps at 320', async ({
  request,
  page,
}) => {
  await request.get(
    'http://127.0.0.1:8015/__scenario?name=standalone-categories',
  )
  await page.goto('/')
  await expect(page.locator('main article.category-card')).toHaveCount(1)
  await expect(
    page.getByRole('button', { name: 'Подробнее: Керамическая плитка' }),
  ).toHaveCount(0)
  await expect(page.locator('#materials')).toHaveCount(0)
  await request.get('http://127.0.0.1:8015/__scenario?name=long-strings')
  await page.setViewportSize({ width: 320, height: 900 })
  await page.goto('/contacts')
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
})

test('mini catalog uses live catalog product data and aligned purchase cards', async ({
  page,
  request,
}, testInfo) => {
  const mock = 'http://127.0.0.1:8015'
  await request.get(`${mock}/__scenario?name=mini-catalog`)
  await request.get(`${mock}/__cart/reset`)
  await request.get(`${mock}/__ssr-performance?reset`)
  const productName = 'Керамогранит с длинным русским названием 1'
  for (const route of ['/', '/about']) {
    const html = await (await request.get(route)).text()
    expect(html).toContain(productName)
    expect(html).toContain('Камень для ванной')
  }

  const issues: string[] = []
  page.on('console', (message) => {
    if (/hydration/i.test(message.text())) issues.push(message.text())
  })
  page.on('pageerror', (error) => issues.push(error.message))
  await page.goto('/about')
  const block = page.getByRole('region', {
    name: 'Подборка керамической плитки',
  })
  const kitchen = block.getByRole('tab', { name: 'Для кухни' })
  const bathroom = block.getByRole('tab', { name: /^Для ванной/ })
  await expect(block.getByRole('tab')).toHaveCount(2)
  await expect(kitchen).toHaveAttribute('aria-selected', 'true')
  const panel = block.getByRole('tabpanel')
  const cards = panel.locator('.product-card')
  await expect(cards).toHaveCount(9)
  await expect(cards.first()).toContainText(/1\s234,50\s₽/)
  await expect(cards.first().locator('.card-price small')).toHaveText('/ м²')
  await expect(panel.getByRole('img').first()).toHaveAttribute(
    'alt',
    'Поверхность материала',
  )
  await expect(panel.locator('.card-stock')).toHaveCount(0)
  await expect(cards.first().getByRole('link').first()).toHaveAttribute(
    'href',
    '/products/product-1',
  )
  await expect(cards.first().locator('.card-meta')).toHaveText(
    'Керамогранит · 600×600 мм',
  )
  await expect(cards.first().locator('.card-brand')).toHaveText(
    'Тестовый бренд',
  )
  await expect(
    cards.nth(1).getByRole('button', { name: 'В корзину +' }),
  ).toBeDisabled()
  await expect(cards.nth(1).getByRole('link')).toHaveCount(2)

  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
    await page.evaluate(() => document.fonts.ready)
    if (width > 520) {
      const priceTops = await cards.evaluateAll((elements) =>
        elements
          .slice(0, 2)
          .map(
            (card) =>
              card.querySelector('.card-price')!.getBoundingClientRect().top,
          ),
      )
      expect(Math.abs(priceTops[0]! - priceTops[1]!)).toBeLessThan(1)
    }
    await block.screenshot({
      path: testInfo.outputPath(`mini-catalog-${width}.png`),
    })
  }

  await page.setViewportSize({ width: 320, height: 900 })
  await kitchen.focus()
  await page.keyboard.press('ArrowRight')
  await expect(bathroom).toBeFocused()
  await expect(bathroom).toHaveAttribute('aria-selected', 'true')
  await expect(panel.getByRole('article')).toHaveCount(1)
  await expect(
    panel.getByRole('heading', { name: 'Камень для ванной' }),
  ).toBeVisible()
  await expect(panel.getByText('Изображение пока не добавлено')).toBeVisible()
  await page.keyboard.press('Home')
  await expect(kitchen).toBeFocused()
  const add = cards.first().getByRole('button', { name: 'В корзину +' })
  await add.focus()
  await page.keyboard.press('Enter')
  await expect(
    page.getByRole('status').filter({ hasText: 'Товар добавлен в корзину.' }),
  ).toBeVisible()
  const stats = await (await request.get(`${mock}/__cart/stats`)).json()
  expect(stats.items).toMatchObject([{ product_id: 1, quantity: 1 }])
  await bathroom.click()
  await expect(bathroom).toHaveAttribute('aria-selected', 'true')
  expect(new URL(page.url()).pathname).toBe('/about')
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  expect(
    await (await request.get(`${mock}/__ssr-performance`)).json(),
  ).not.toContain('catalog')
  expect(issues).toEqual([])
  await kitchen.click()
  await cards
    .first()
    .getByRole('link', { name: productName, exact: true })
    .click()
  await expect(page).toHaveURL(/\/products\/product-1$/)
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: productName,
    }),
  ).toBeVisible()
  await request.get(`${mock}/__scenario?name=mini-catalog-updated`)
  await page.goto('/about')
  await expect(cards.first().getByRole('heading')).toHaveText(
    'Керамогранит после обновления',
  )
  await expect(cards.first().locator('.card-price')).toContainText(
    /1\s799,00\s₽/,
  )
})

test('an old catalog block without configured tabs adds no section or request', async ({
  request,
}) => {
  const mock = 'http://127.0.0.1:8015'
  await request.get(`${mock}/__scenario?name=mini-catalog-legacy`)
  await request.get(`${mock}/__ssr-performance?reset`)
  const response = await request.get('/about')
  expect(response.status()).toBe(200)
  expect(await response.text()).not.toContain('role="tablist"')
  expect(
    await (await request.get(`${mock}/__ssr-performance`)).json(),
  ).not.toContain('catalog')
})
