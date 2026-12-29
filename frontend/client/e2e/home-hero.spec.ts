import { expect, test, type Page } from '@playwright/test'

const hero = (page: Page) => page.getByRole('region', { name: 'Главный экран' })
const current = (page: Page) => hero(page).locator('.hero__count strong')
const progress = (page: Page) =>
  hero(page)
    .locator('.hero__next-fill')
    .evaluate((element) =>
      Number((element as HTMLElement).style.getPropertyValue('--progress')),
    )

test.beforeEach(async ({ page, request }) => {
  await request.get('http://127.0.0.1:8015/__scenario?name=hero-lifecycle')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const start = new Date('2026-12-29T12:00:00Z')
  await page.clock.install({ time: start })
  await page.clock.pauseAt(new Date(start.getTime() + 1000))
})

test('public SSR hydrates; hover and keyboard focus preserve progress until both leave', async ({
  page,
  request,
}) => {
  const html = await (await request.get('/')).text()
  expect(html).toContain('Материалы для вашего дома')
  expect(html).toContain('aria-label="Следующий слайд"')
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (/hydration/i.test(message.text())) errors.push(message.text())
  })
  await page.goto('/')
  await expect(current(page)).toHaveText('01')
  // A DOM write by the progress frame also confirms client mount completed.
  await page.clock.runFor(2000)
  expect(await progress(page)).toBeCloseTo(2000 / 6500, 2)
  await hero(page).hover({ position: { x: 10, y: 10 } })
  const next = hero(page).getByRole('button', { name: 'Следующий слайд' })
  await next.focus()
  const paused = await progress(page)
  await page.clock.runFor(10_000)
  await expect(current(page)).toHaveText('01')
  expect(await progress(page)).toBe(paused)
  await page.mouse.move(0, 0)
  await page.clock.runFor(10_000)
  await expect(current(page)).toHaveText('01')
  expect(await progress(page)).toBe(paused)
  await page.keyboard.press('Tab')
  await expect(
    hero(page).getByRole('button', { name: /^Слайд 1:/ }),
  ).toBeFocused()
  await page.clock.runFor(10_000)
  await expect(current(page)).toHaveText('01')
  // Move focus outside without changing the route.
  await page
    .getByRole('banner')
    .getByRole('link', { name: 'AgatCeramic' })
    .focus()
  await page.clock.runFor(4499)
  await expect(current(page)).toHaveText('01')
  await page.clock.runFor(1)
  await expect(current(page)).toHaveText('02')
  await next.focus()
  await page.keyboard.press('Enter')
  await expect(current(page)).toHaveText('01')
  await page.clock.runFor(20_000)
  await expect(current(page)).toHaveText('01')
  expect(errors).toEqual([])
})

test('visibility pauses the public slider; live reduced motion disables autoplay and keeps manual controls', async ({
  page,
}) => {
  await page.goto('/')
  await expect(current(page)).toHaveText('01')
  await page.clock.runFor(2000)
  // Chromium cannot reliably background a tab in headless mode. Override only
  // visibilityState and dispatch its native event, retaining the actual listener.
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'hidden',
    })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  const paused = await progress(page)
  await page.clock.runFor(20_000)
  expect(await progress(page)).toBe(paused)
  await expect(current(page)).toHaveText('01')
  await page.evaluate(() => {
    delete (document as unknown as { visibilityState?: string }).visibilityState
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.clock.runFor(4499)
  await expect(current(page)).toHaveText('01')
  await page.clock.runFor(1)
  await expect(current(page)).toHaveText('02')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(hero(page).locator('.hero__next-fill')).toHaveCount(0)
  await page.clock.runFor(20_000)
  await expect(current(page)).toHaveText('02')
  await hero(page).getByRole('button', { name: 'Предыдущий слайд' }).focus()
  await page.keyboard.press('Space')
  await expect(current(page)).toHaveText('01')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect(hero(page).locator('.hero__next-fill')).toHaveCount(1)
  await page.clock.runFor(10_000)
  await expect(current(page)).toHaveText('01')
  await page
    .getByRole('banner')
    .getByRole('link', { name: 'AgatCeramic' })
    .focus()
  await page.clock.runFor(6499)
  await expect(current(page)).toHaveText('01')
  await page.clock.runFor(1)
  await expect(current(page)).toHaveText('02')
})

test('client navigation stops writes to the detached hero and returning starts one fresh countdown', async ({
  page,
}) => {
  await page.goto('/')
  await expect(current(page)).toHaveText('01')
  await page.clock.runFor(2000)
  await page.evaluate(() => {
    const fill = document.querySelector<HTMLElement>('.hero__next-fill')!
    const observer = new MutationObserver((records) => {
      if (!fill.isConnected) detached.writes += records.length
    })
    const detached = { fill, writes: 0, observer }
    observer.observe(fill, { attributes: true, attributeFilter: ['style'] })
    Object.assign(window, { detachedHero: detached })
  })
  await page
    .getByRole('banner')
    .getByRole('link', { name: 'О нас', exact: true })
    .click()
  // Nuxt's navigation can schedule animation/idle callbacks too. Let them run
  // while waiting for the client route, keeping the clock under test control.
  await expect
    .poll(async () => {
      await page.clock.runFor(50)
      return new URL(page.url()).pathname
    })
    .toBe('/about')
  await expect(hero(page)).toHaveCount(0)
  await page.clock.runFor(20_000)
  expect(
    await page.evaluate(() => {
      const detached = (
        window as unknown as {
          detachedHero: { writes: number; observer: MutationObserver }
        }
      ).detachedHero
      detached.observer.disconnect()
      return detached.writes
    }),
  ).toBe(0)
  await page
    .getByRole('banner')
    .getByRole('link', { name: 'Главная', exact: true })
    .click()
  await expect
    .poll(async () => {
      await page.clock.runFor(50)
      return new URL(page.url()).pathname
    })
    .toBe('/')
  await expect(current(page)).toHaveText('01')
  await page.mouse.move(0, 0)
  await page.clock.runFor(6400)
  await expect(current(page)).toHaveText('01')
  await page.clock.runFor(100)
  await expect(current(page)).toHaveText('02')
})
