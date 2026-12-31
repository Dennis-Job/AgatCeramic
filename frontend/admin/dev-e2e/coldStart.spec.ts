import { normalizePath } from 'vite'
import { expect, test } from './fixtures'
import type { Page } from '../e2e/fixtures'

async function expectSharedModules(page: Page) {
  const formatted = await page.evaluate(
    async ({ phoneUrl, moneyUrl }) => {
      const phone = await import(phoneUrl)
      const money = await import(moneyUrl)
      return {
        phone: phone.formatPhone('+74951204567'),
        money: money
          .formatMoney('900719925474099.93')
          .replace(/[\u00a0\u202f]/g, ' '),
      }
    },
    { phoneUrl: '/src/utils/phone.ts', moneyUrl: '/src/utils/formatMoney.ts' },
  )
  expect(formatted).toEqual({
    phone: '+7 (495) 120-45-67',
    money: '900 719 925 474 099,93 ₽',
  })
}

test('cold login renders with shared modules and keeps filesystem access restricted', async ({
  page,
  request,
  devServer,
  browserIssueGuard,
}) => {
  browserIssueGuard.allowApiError(401, '/api/v1/admin/auth/me')
  await page.route('**/api/v1/**', (route) =>
    route.fulfill({
      status: 401,
      json: { error: { message: 'Unauthenticated' } },
    }),
  )
  await page.goto(`${devServer.url}/login`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByLabel('Email')).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Войти', exact: true }),
  ).toBeEnabled()

  await expectSharedModules(page)
  const outside = await request.get(
    `${devServer.url}/@fs/${normalizePath(devServer.outsideFile)}`,
  )
  expect(outside.status()).toBe(403)
})

test('cold protected entry restores the session before rendering the profile', async ({
  page,
  devServer,
}) => {
  await page.route('**/api/v1/**', (route) => {
    if (new URL(route.request().url()).pathname === '/api/v1/admin/auth/me')
      return route.fulfill({
        json: {
          data: {
            id: 1,
            name: 'Тестовый администратор',
            email: 'admin@example.test',
            status: 'active',
            last_login_at: null,
            permissions: [],
          },
        },
      })
    return route.abort('blockedbyclient')
  })
  await page.goto(`${devServer.url}/profile`, { waitUntil: 'domcontentloaded' })
  await expect(
    page.getByRole('heading', { name: 'Мой профиль', exact: true }),
  ).toBeVisible()
  await expect(page.getByLabel('Email')).toHaveValue('admin@example.test')
})

test('cold protected entry redirects a guest without fetching the protected view', async ({
  page,
  devServer,
  browserIssueGuard,
}) => {
  const protectedViews: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/src/views/ProfileView.vue'))
      protectedViews.push(request.url())
  })
  browserIssueGuard.allowApiError(401, '/api/v1/admin/auth/me')
  await page.route('**/api/v1/**', (route) =>
    route.fulfill({
      status: 401,
      json: { error: { message: 'Unauthenticated' } },
    }),
  )
  await page.goto(`${devServer.url}/profile`, { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(`${devServer.url}/login`)
  await expect(page.getByLabel('Email')).toBeVisible()
  expect(protectedViews).toEqual([])
})
