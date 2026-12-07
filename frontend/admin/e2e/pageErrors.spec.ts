import { test as playwrightTest } from '@playwright/test'
import AxeBuilder from './approvedAccessibility'
import { expect, test } from './fixtures'

const sessionPath = '**/api/v1/admin/auth/me'

// This scenario deliberately logs an exception and checks that it is handled.
playwrightTest(
  'an unexpected render error allows leaving the broken page',
  async ({ page }) => {
    const uncaught: Error[] = []
    page.on('pageerror', (error) => uncaught.push(error))
    await page.route(sessionPath, (route) =>
      route.fulfill({
        json: { data: { id: 1, permissions: ['orders.view'] } },
      }),
    )
    await page.route('**/api/v1/admin/notification-counts', (route) =>
      route.fulfill({ json: { data: { orders: 0 } } }),
    )
    await page.route(/\/assets\/OrdersView-[\w-]+\.js$/, (route) =>
      route.fulfill({
        contentType: 'application/javascript',
        body: 'export default { render() { throw new Error("local mock runtime failure") } }',
      }),
    )

    await page.goto('/orders?status=new')
    await expect(
      page.getByRole('heading', { name: 'Ошибка сервера', level: 1 }),
    ).toBeFocused()
    await expect(page.getByText('Ошибка 500')).toBeVisible()
    await expect(page.getByText('local mock runtime failure')).toHaveCount(0)
    await expect(page).toHaveURL('/orders?status=new')
    expect(uncaught).toEqual([])

    await page.route(sessionPath, (route) => route.fulfill({ status: 401 }))
    const homeNavigation = page.waitForRequest(
      (request) =>
        request.isNavigationRequest() &&
        new URL(request.url()).pathname === '/',
    )
    await page.getByRole('link', { name: 'На главную' }).click()
    await homeNavigation
    await expect(page).toHaveURL('/login')
  },
)

test('a blocked session still allows signing in with another account', async ({
  page,
  browserIssueGuard,
}) => {
  browserIssueGuard.allowApiError(403, '/api/v1/admin/auth/me')
  await page.route(sessionPath, (route) => route.fulfill({ status: 403 }))

  await page.goto('/orders')
  await expect(page.getByText('Ошибка 403')).toBeVisible()
  await page.getByRole('link', { name: 'На страницу входа' }).click()
  await expect(page).toHaveURL('/login')
  await expect(
    page.getByRole('heading', { name: 'Вход в админ-панель' }),
  ).toBeVisible()
})

test('an unknown address has an accessible error page even without the API', async ({
  page,
}) => {
  let sessionRequests = 0
  await page.route(sessionPath, (route) => {
    sessionRequests += 1
    return route.fulfill({ status: 401 })
  })
  await page.goto('/missing/admin/page')
  const heading = page.getByRole('heading', {
    level: 1,
    name: 'Страница не найдена',
  })
  const home = page.getByRole('link', { name: 'На главную' })
  await expect(heading).toBeFocused()
  await expect(page.getByText('Ошибка 404')).toBeVisible()
  await expect(page).toHaveTitle('Страница не найдена | AgatCeramic')
  await expect(home).toHaveAttribute('href', '/')
  await page.keyboard.press('Tab')
  await expect(home).toBeFocused()
  expect(sessionRequests).toBe(0)

  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 720 })
    await expect(home).toBeInViewport()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width)
    if (width === 320 || width === 1280) {
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
      await test.info().attach(`admin-404-${width}`, {
        body: await page.screenshot(),
        contentType: 'image/png',
      })
    }
  }
})

for (const [status, title] of [
  [500, 'Ошибка сервера'],
  [503, 'Админ-панель временно недоступна'],
] as const) {
  test(`session check error ${status} is shown in place and can be retried`, async ({
    page,
    browserIssueGuard,
  }) => {
    browserIssueGuard.allowApiError(status, '/api/v1/admin/auth/me')
    browserIssueGuard.allowApiError(401, '/api/v1/admin/auth/me')
    await page.route(sessionPath, (route) => route.fulfill({ status: 401 }))
    await page.route(
      sessionPath,
      (route) => route.fulfill({ status, body: 'Private diagnostic text' }),
      { times: 1 },
    )

    await page.goto('/orders?status=new')
    await expect(page).toHaveURL('/orders?status=new')
    await expect(
      page.getByRole('heading', { name: title, level: 1 }),
    ).toBeFocused()
    await expect(page.getByText(`Ошибка ${status}`)).toBeVisible()
    await expect(page.getByText('Private diagnostic text')).toHaveCount(0)
    await test.info().attach(`admin-${status}`, {
      body: await page.screenshot(),
      contentType: 'image/png',
    })

    await page.getByRole('button', { name: 'Повторить загрузку' }).click()
    await expect(page).toHaveURL('/login')
    await expect(
      page.getByRole('heading', { name: 'Вход в админ-панель' }),
    ).toBeVisible()
  })
}
