import AxeBuilder from './approvedAccessibility'
import { expect, test, type Page } from './fixtures'

const profilePath = '/api/v1/admin/auth/me'
const user = {
  id: 1,
  name: 'Тестовый администратор',
  email: 'admin@example.test',
  status: 'active',
  last_login_at: null,
  permissions: [],
}

async function openProfile(page: Page) {
  const updates: unknown[] = []
  const logoutRequests: string[] = []
  await page.route('**/sanctum/csrf-cookie', (route) =>
    route.fulfill({ status: 204 }),
  )
  await page.route('**/api/v1/admin/auth/logout', (route) => {
    logoutRequests.push(route.request().method())
    return route.fulfill({ status: 401 })
  })
  await page.route(`**${profilePath}`, (route) => {
    if (route.request().method() === 'GET')
      return route.fulfill({ json: { data: user } })

    const update = route.request().postDataJSON() as {
      name?: string
      email?: string
      current_password?: string
    }
    updates.push(update)
    if (update.current_password === 'wrong-password') {
      return route.fulfill({
        status: 422,
        json: {
          error: {
            code: 'validation_failed',
            details: { current_password: ['Текущий пароль указан неверно.'] },
          },
        },
      })
    }

    return route.fulfill({
      json: {
        data: {
          ...user,
          name: update.name ?? user.name,
          email: update.email ?? user.email,
        },
      },
    })
  })
  await page.goto('/profile')
  return {
    updates,
    logoutRequests,
    name: page.getByLabel('Имя'),
    email: page.getByLabel('Email'),
    currentPassword: page.getByLabel('Текущий пароль'),
    save: page.getByRole('button', { name: 'Сохранить', exact: true }),
  }
}

test('profile saves a name change without confirming a canonical email', async ({
  page,
}) => {
  const profile = await openProfile(page)
  await profile.name.fill('Обновлённое имя')
  await profile.email.fill('  ADMIN@example.test  ')
  await expect(profile.currentPassword).toHaveCount(0)
  await profile.save.click()

  await expect(page.getByRole('status')).toContainText('Профиль сохранён')
  expect(profile.updates).toEqual([{ name: 'Обновлённое имя' }])
})

test('profile requires the current password for email and keeps the session after retry', async ({
  page,
  browserIssueGuard,
}) => {
  browserIssueGuard.allowApiError(422, profilePath)
  const profile = await openProfile(page)
  await expect(profile.currentPassword).toHaveCount(0)
  await profile.email.fill('new@example.test')
  await expect(profile.currentPassword).toHaveAttribute(
    'autocomplete',
    'current-password',
  )
  await expect(profile.currentPassword).toHaveAttribute('type', 'password')
  await expect(profile.currentPassword).toHaveAttribute('required', '')
  await profile.save.click()
  await expect(profile.currentPassword).toBeFocused()
  expect(profile.updates).toHaveLength(0)

  await profile.currentPassword.fill('wrong-password')
  await profile.currentPassword.press('Enter')
  await expect(page.getByRole('alert')).toHaveText(
    'Текущий пароль указан неверно.',
  )
  await expect(profile.currentPassword).toHaveAttribute('aria-invalid', 'true')
  await expect(profile.currentPassword).toHaveValue('')
  await expect(profile.email).toHaveValue('new@example.test')

  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(profile.currentPassword).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width)
  }
  const accessibility = await new AxeBuilder({ page }).analyze()
  expect(
    accessibility.violations.filter((item) =>
      ['serious', 'critical'].includes(item.impact ?? ''),
    ),
  ).toEqual([])

  await profile.currentPassword.fill('old-password')
  await profile.save.click()
  await expect(page.getByRole('status')).toContainText('Профиль сохранён')
  await expect(page).toHaveURL('/profile')
  await expect(profile.currentPassword).toHaveCount(0)
  expect(profile.logoutRequests).toEqual([])
  expect(profile.updates).toEqual([
    {
      name: user.name,
      email: 'new@example.test',
      current_password: 'wrong-password',
    },
    {
      name: user.name,
      email: 'new@example.test',
      current_password: 'old-password',
    },
  ])
})

test('profile shows the login notice after a password change without a second logout request', async ({
  page,
}) => {
  const profile = await openProfile(page)
  await page.getByLabel('Новый пароль').fill('new-password-123')
  await page.getByLabel('Подтверждение').fill('new-password-123')
  await expect(profile.currentPassword).toBeVisible()
  await profile.currentPassword.fill('old-password')
  await profile.save.click()

  await expect(page).toHaveURL('/login?password_changed=1')
  await expect(page.getByRole('status')).toContainText(
    'Теперь войдите с новым паролем',
  )
  expect(profile.updates).toEqual([
    {
      name: user.name,
      current_password: 'old-password',
      password: 'new-password-123',
      password_confirmation: 'new-password-123',
    },
  ])
  expect(profile.logoutRequests).toEqual([])
})
