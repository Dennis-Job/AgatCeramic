import type { Route } from '@playwright/test'
import AxeBuilder from './approvedAccessibility'
import { createDeferredApiRequests } from './deferredApi'
import { expect, test, type Page } from './fixtures'
import type { Employee } from '../src/features/employees/types/employee.types'

const listPath = '/api/v1/admin/users'
const initialEmployee = employee(1, 'Начальный сотрудник')
const olderEmployee = employee(2, 'Анна Поиск')
const newerEmployee = employee(3, 'Борис Поиск', 'blocked')

function employee(
  id: number,
  name: string,
  status: Employee['status'] = 'active',
): Employee {
  return {
    id,
    name,
    email: `employee-${id}@example.test`,
    status,
    last_login_at: null,
    roles: [],
    can_update: false,
    can_delete: false,
  }
}

async function mockEmployees(page: Page) {
  const deferred = createDeferredApiRequests()
  const plans = new Map<
    string,
    { key: string; data: Employee[]; error: string }[]
  >()
  let nextRequest = 0
  const requestKey = (search: string, status: string) =>
    JSON.stringify([search, status])

  await page.route('**/api/v1/**', async (route: Route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/api/v1/admin/auth/me')
      return route.fulfill({
        json: {
          data: {
            id: 99,
            name: 'Тестовый наблюдатель',
            email: 'observer@example.test',
            status: 'active',
            permissions: ['admin-users.view', 'roles.view'],
          },
        },
      })
    if (url.pathname === listPath) {
      const key = requestKey(
        url.searchParams.get('search') ?? '',
        url.searchParams.get('status') ?? '',
      )
      const plan = plans.get(key)?.shift()
      if (plan) await deferred.wait(plan.key)
      if (plan?.error)
        return route.fulfill({
          status: 500,
          json: { error: { message: plan.error } },
        })
      const data = plan?.data ?? [initialEmployee]
      return route.fulfill({
        json: {
          data,
          meta: {
            current_page: 1,
            last_page: 1,
            per_page: 50,
            total: data.length,
          },
        },
      })
    }
    if (url.pathname === '/api/v1/admin/roles')
      return route.fulfill({ json: { data: [] } })
    return route.fulfill({ json: { data: [] } })
  })

  return {
    defer(search: string, data: Employee[], status = '', error = '') {
      const key = String(++nextRequest)
      const pending = deferred.defer(key)
      const match = requestKey(search, status)
      const queue = plans.get(match) ?? []
      queue.push({ key, data, error })
      plans.set(match, queue)
      return {
        requested: pending.requested,
        release: pending.release,
        async finish() {
          const response = page.waitForResponse((response) => {
            const url = new URL(response.url())
            return (
              url.pathname === listPath &&
              (url.searchParams.get('search') ?? '') === search &&
              (url.searchParams.get('status') ?? '') === status
            )
          })
          pending.release()
          await (await response).finished()
          // Wait for the fetch continuation and Vue's render before asserting
          // that a stale response did not alter the already-visible state.
          await page.evaluate(
            () =>
              new Promise<void>((resolve) =>
                requestAnimationFrame(() =>
                  requestAnimationFrame(() => resolve()),
                ),
              ),
          )
        },
      }
    },
  }
}

const loading = (page: Page) =>
  page.getByRole('status').filter({ hasText: 'Загрузка сотрудников' })
const heading = (page: Page, name: string) =>
  page.getByRole('heading', { name, exact: true })

async function search(page: Page, value: string): Promise<void> {
  const input = page.getByLabel('Поиск сотрудников', { exact: true })
  await input.fill(value)
  await input.press('Enter')
}

for (const order of ['older-first', 'newer-first'] as const) {
  test(`employee search preserves latest rows and loading with ${order} responses`, async ({
    page,
  }) => {
    const api = await mockEmployees(page)
    await page.goto('/employees')
    await expect(heading(page, initialEmployee.name)).toBeVisible()
    const older = api.defer('Анна', [olderEmployee])
    const newer = api.defer('Борис', [newerEmployee])
    try {
      await search(page, 'Анна')
      await older.requested
      await search(page, 'Борис')
      await newer.requested
      if (order === 'older-first') {
        await older.finish()
        await expect(loading(page)).toBeVisible()
        await expect(heading(page, olderEmployee.name)).toHaveCount(0)
        await newer.finish()
      } else {
        await newer.finish()
        await expect(heading(page, newerEmployee.name)).toBeVisible()
        await older.finish()
      }
      await expect(heading(page, newerEmployee.name)).toBeVisible()
      await expect(heading(page, olderEmployee.name)).toHaveCount(0)
      await expect(loading(page)).toHaveCount(0)
      await expect(page.getByLabel('Поиск сотрудников')).toHaveValue('Борис')
    } finally {
      older.release()
      newer.release()
    }
  })
}

for (const order of ['before-current', 'after-current'] as const) {
  test(`employee search ignores an older error ${order} success`, async ({
    page,
    browserIssueGuard,
  }) => {
    browserIssueGuard.allowApiError(500, listPath)
    const api = await mockEmployees(page)
    await page.goto('/employees')
    await expect(heading(page, initialEmployee.name)).toBeVisible()
    const older = api.defer('Анна', [], '', 'Запоздалая ошибка сотрудников')
    const newer = api.defer('Борис', [newerEmployee])
    try {
      await search(page, 'Анна')
      await older.requested
      await search(page, 'Борис')
      await newer.requested
      if (order === 'before-current') {
        await older.finish()
        await expect(loading(page)).toBeVisible()
        await newer.finish()
      } else {
        await newer.finish()
        await older.finish()
      }
      await expect(heading(page, newerEmployee.name)).toBeVisible()
      await expect(page.getByText('Запоздалая ошибка сотрудников')).toHaveCount(
        0,
      )
      await expect(loading(page)).toHaveCount(0)
    } finally {
      older.release()
      newer.release()
    }
  })
}

test('employee status change supersedes a pending search using keyboard controls', async ({
  page,
}) => {
  const api = await mockEmployees(page)
  await page.goto('/employees')
  await expect(heading(page, initialEmployee.name)).toBeVisible()
  const older = api.defer('Поиск', [olderEmployee])
  const newer = api.defer('Поиск', [newerEmployee], 'blocked')
  try {
    await search(page, 'Поиск')
    await older.requested
    const status = page.getByRole('button', {
      name: 'Фильтр по статусу',
      exact: true,
    })
    await status.focus()
    await status.press('Enter')
    await page
      .getByRole('button', { name: 'Заблокированные', exact: true })
      .press('Enter')
    await newer.requested
    await newer.finish()
    await older.finish()
    await expect(heading(page, newerEmployee.name)).toBeVisible()
    await expect(heading(page, olderEmployee.name)).toHaveCount(0)
    await expect(status).toBeFocused()
    await expect(status).toContainText('Заблокированные')
  } finally {
    older.release()
    newer.release()
  }
})

test('employee retry recovers from current failure and ignores a still-pending older success', async ({
  page,
  browserIssueGuard,
}) => {
  browserIssueGuard.allowApiError(500, listPath)
  const api = await mockEmployees(page)
  await page.goto('/employees')
  await expect(heading(page, initialEmployee.name)).toBeVisible()
  const older = api.defer('Анна', [olderEmployee])
  const failed = api.defer('Борис', [], '', 'Не удалось получить сотрудников')
  const retry = api.defer('Борис', [newerEmployee])
  try {
    await search(page, 'Анна')
    await older.requested
    await search(page, 'Борис')
    await failed.requested
    await failed.finish()
    await expect(page.getByRole('alert')).toContainText(
      'Не удалось получить сотрудников',
    )
    await page.getByRole('button', { name: 'Найти', exact: true }).click()
    await retry.requested
    await older.finish()
    await expect(loading(page)).toBeVisible()
    await retry.finish()
    await expect(heading(page, newerEmployee.name)).toBeVisible()
    await expect(heading(page, olderEmployee.name)).toHaveCount(0)
    await expect(page.getByRole('alert')).toHaveCount(0)
  } finally {
    older.release()
    failed.release()
    retry.release()
  }
})

test('leaving and returning to employees isolates the new workspace from a late response', async ({
  page,
}) => {
  const api = await mockEmployees(page)
  await page.goto('/employees')
  await expect(heading(page, initialEmployee.name)).toBeVisible()
  const older = api.defer('Анна', [olderEmployee])
  try {
    await search(page, 'Анна')
    await older.requested
    const navigation = page.getByRole('navigation', {
      name: 'Команда и доступ',
      exact: true,
    })
    await navigation
      .getByRole('link', { name: 'Роли и права', exact: true })
      .click()
    await expect(page).toHaveURL(/\/roles$/)
    await navigation
      .getByRole('link', { name: 'Сотрудники', exact: true })
      .click()
    await expect(heading(page, initialEmployee.name)).toBeVisible()
    await older.finish()
    await expect(page.getByLabel('Поиск сотрудников')).toHaveValue('')
    await expect(heading(page, initialEmployee.name)).toBeVisible()
    await expect(heading(page, olderEmployee.name)).toHaveCount(0)
  } finally {
    older.release()
  }
})

test('employee loading, error, empty and recovered states remain usable at five widths', async ({
  page,
  browserIssueGuard,
}) => {
  browserIssueGuard.allowApiError(500, listPath)
  const api = await mockEmployees(page)
  await page.goto('/employees')
  await expect(heading(page, initialEmployee.name)).toBeVisible()
  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    const failure = api.defer(
      'ошибка',
      [],
      '',
      'Не удалось получить сотрудников',
    )
    try {
      await search(page, 'ошибка')
      await failure.requested
      await expect(loading(page)).toBeVisible()
      await expect(page.getByLabel('Поиск сотрудников')).toBeEnabled()
      await expect(
        page.getByRole('button', { name: 'Найти', exact: true }),
      ).toBeEnabled()
      await page.screenshot({
        path: `.tmp/employees-concurrency/loading-${width}.png`,
        fullPage: true,
      })
      await failure.finish()
      await expect(page.getByRole('alert')).toContainText(
        'Не удалось получить сотрудников',
      )
      await page.screenshot({
        path: `.tmp/employees-concurrency/error-${width}.png`,
        fullPage: true,
      })
      const empty = api.defer('пусто', [])
      try {
        await search(page, 'пусто')
        await empty.requested
        await empty.finish()
        await expect(
          page.getByRole('status').filter({ hasText: 'Сотрудники не найдены' }),
        ).toBeVisible()
        await page.screenshot({
          path: `.tmp/employees-concurrency/empty-${width}.png`,
          fullPage: true,
        })
      } finally {
        empty.release()
      }
      await search(page, '')
      await expect(heading(page, initialEmployee.name)).toBeVisible()
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        `overflow at ${width}px`,
      ).toBe(true)
      await page.screenshot({
        path: `.tmp/employees-concurrency/recovered-${width}.png`,
        fullPage: true,
      })
      if (width === 320 || width === 1280) {
        const accessibility = await new AxeBuilder({ page }).analyze()
        expect(accessibility.violations).toEqual([])
      }
    } finally {
      failure.release()
    }
  }
})
