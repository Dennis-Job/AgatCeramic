import { expect, test } from '@playwright/test'

for (const path of ['/', '/preview/home']) {
  test(`header measurements keep the first screen and search aligned on ${path}`, async ({
    page,
    request,
    context,
  }, testInfo) => {
    await request.get(
      'http://127.0.0.1:8015/__scenario?name=home-brand-carousel',
    )
    await context.addCookies([
      {
        name: 'preview_test_session',
        value: 'employee',
        url: 'http://127.0.0.1:8015',
        sameSite: 'Lax',
      },
    ])
    const issues: string[] = []
    page.on('pageerror', (error) => issues.push(error.message))
    page.on('console', (message) => {
      if (/hydration/i.test(message.text())) issues.push(message.text())
    })
    await page.goto(path)
    const header = page.locator('.site-header')
    const topbar = page.locator('.topbar')
    const hero = page.getByRole('region', { name: 'Главный экран' })
    const search = page.locator('#site-search')

    for (const width of [320, 640, 768, 1024, 1280]) {
      await page.setViewportSize({ width, height: 1180 })
      await page.evaluate(() => window.scrollTo(0, 0))
      await expect
        .poll(() =>
          hero.evaluate((element) => element.getBoundingClientRect().bottom),
        )
        .toBeCloseTo(1180, 0)
      await page.getByRole('button', { name: 'Открыть поиск' }).click()
      await expect(search).toBeFocused()
      await expect(page.locator('body')).toHaveClass(/has-overlay/)
      await expect
        .poll(async () => {
          const box = (await header.boundingBox())!
          return Math.abs((await search.boundingBox())!.y - box.y - box.height)
        })
        .toBeLessThan(1)
      await page.screenshot({
        path: testInfo.outputPath(`search-${width}.png`),
      })
      await page.keyboard.press('Escape')
      await expect(search).toHaveCount(0)
      await expect(page.locator('body')).not.toHaveClass(/has-overlay/)
    }

    // Exercise ResizeObserver without a viewport resize, including no topbar area.
    for (const height of [78, 0, 40]) {
      await topbar.evaluate((element, height) => {
        element.style.display = height ? '' : 'none'
        const inner = element.firstElementChild as HTMLElement
        inner.style.minHeight = `${height}px`
      }, height)
      await expect
        .poll(() =>
          hero.evaluate((element) => element.getBoundingClientRect().bottom),
        )
        .toBeCloseTo(1180, 0)
    }

    await page.evaluate(() => window.scrollTo(0, 250))
    await expect(header).toHaveClass(/site-header--scrolled/)
    await page.getByRole('button', { name: 'Открыть поиск' }).click()
    await header.evaluate((element) => {
      element.style.minHeight = '92px'
    })
    await page.setViewportSize({ width: 768, height: 1000 })
    await expect
      .poll(async () => {
        const box = (await header.boundingBox())!
        return Math.abs((await search.boundingBox())!.y - box.y - box.height)
      })
      .toBeLessThan(1)
    await expect(page.locator('.backdrop')).toHaveCSS('top', '92px')
    await page.keyboard.press('Escape')
    await expect(search).toHaveCount(0)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
    expect(issues).toEqual([])
  })
}
