import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const scenarioUrl = 'http://127.0.0.1:8015/__scenario'
const carouselName = 'Бренды'

test.beforeEach(async ({ request }) => {
  await request.get(scenarioUrl, { params: { name: 'home-brand-carousel' } })
})

test('the first slide fills the available screen before the brands', async ({
  page,
}) => {
  const hero = page.getByRole('region', { name: 'Главный экран' })
  const brands = page.getByRole('navigation', {
    name: carouselName,
    exact: true,
  })

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')

  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
    { width: 768, height: 1180 },
    { width: 390, height: 1000 },
  ]) {
    await page.setViewportSize(viewport)
    await expect
      .poll(() =>
        hero.evaluate((element) => element.getBoundingClientRect().bottom),
      )
      .toBeCloseTo(viewport.height, 0)
    await expect(brands).not.toBeInViewport()
  }

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.locator('.topbar__inner').evaluate((element) => {
    element.style.minHeight = '78px'
  })
  await expect
    .poll(() =>
      hero.evaluate((element) => element.getBoundingClientRect().bottom),
    )
    .toBeCloseTo(900, 0)
  await expect(brands).not.toBeInViewport()
  await brands.scrollIntoViewIfNeeded()
  await expect(brands).toBeInViewport()
})

test('SSR includes the logo link and reduced motion keeps one keyboard-accessible copy', async ({
  page,
  request,
}) => {
  const response = await request.get('/')
  const html = await response.text()
  expect(html).toMatch(/href="\/brand\/atlas"[^>]*><img[^>]*alt="Atlas"/)
  expect(html).not.toContain('href="/brand/empty"')

  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (/hydration/i.test(message.text())) errors.push(message.text())
  })
  await page.goto('/')
  const carousel = page.getByRole('navigation', {
    name: carouselName,
    exact: true,
  })
  const atlas = carousel.getByRole('link', { name: 'Atlas', exact: true })
  const logo = atlas.locator('img')
  await expect(carousel.getByRole('link')).toHaveCount(1)
  await expect(carousel.getByRole('button')).toHaveCount(0)
  await expect(logo).toHaveCSS('filter', 'grayscale(1)')
  await atlas.hover()
  await expect(logo).toHaveCSS('filter', 'none')
  await page.mouse.move(0, 0)
  await expect(logo).toHaveCSS('filter', 'grayscale(1)')
  await page.keyboard.press('Tab')
  await atlas.focus()
  await expect(atlas).toBeFocused()
  await expect(atlas).toHaveCSS('outline-style', 'solid')
  await expect(logo).toHaveCSS('filter', 'none')
  await expect
    .poll(() => logo.evaluate((image) => image.naturalWidth))
    .toBeGreaterThan(0)
  expect(
    (await new AxeBuilder({ page }).include('.brand-carousel').analyze())
      .violations,
  ).toEqual([])
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/brand\/atlas$/)
  await expect(
    page.getByRole('heading', { name: 'Atlas', exact: true }),
  ).toBeVisible()
  expect(errors).toEqual([])
})

test('one logo fills the moving sequence at each width, including through the wrap', async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const viewport = page.locator('.brand-carousel__viewport')
  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await viewport.hover()
    await expect
      .poll(() =>
        viewport.evaluate((el) => {
          const cycleWidth = el.firstElementChild!.getBoundingClientRect().width
          return (
            el.scrollWidth - cycleWidth >= el.clientWidth &&
            document.documentElement.scrollWidth <= innerWidth
          )
        }),
      )
      .toBe(true)
    if (width === 320 || width === 1280) {
      await page.screenshot({
        path: testInfo.outputPath(`home-brand-carousel-${width}.png`),
      })
    }
  }
  await viewport.evaluate((el) => {
    el.scrollLeft = el.firstElementChild!.getBoundingClientRect().width - 10
  })
  await page.mouse.move(0, 0)
  await expect
    .poll(() => viewport.evaluate((el) => el.scrollLeft))
    .toBeLessThan(80)

  const carousel = page.getByRole('navigation', {
    name: carouselName,
    exact: true,
  })
  await expect(carousel.getByRole('link')).toHaveCount(1)
  await carousel
    .getByRole('button', { name: 'Приостановить прокрутку брендов' })
    .click()
  await expect(page.locator('.brand-carousel__cycle')).toHaveCount(1)
  await carousel
    .getByRole('button', { name: 'Запустить прокрутку брендов' })
    .click()
  await expect(page.locator('.brand-carousel__cycle').nth(1)).toBeAttached()
  await page
    .locator('.brand-carousel__cycle')
    .nth(1)
    .getByAltText('Atlas')
    .click()
  await expect(page).toHaveURL(/\/brand\/atlas$/)
})

test('empty or unavailable brand results leave the rest of the home page usable', async ({
  page,
  request,
}) => {
  for (const name of [
    'home-brand-carousel-empty',
    'home-brand-carousel-error',
  ]) {
    await request.get(scenarioUrl, { params: { name } })
    const response = await page.goto('/')
    expect(response?.ok()).toBe(true)
    await expect(
      page.getByRole('navigation', { name: carouselName, exact: true }),
    ).toHaveCount(0)
    await expect(page.getByText('Опубликованная главная')).toBeVisible()
  }
})
