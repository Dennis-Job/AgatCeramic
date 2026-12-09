import { orderStatistics } from './orderStatisticsFixtures'
import { orderSummaryFixture } from './orderSummaryFixture'
import AxeBuilder from './approvedAccessibility'
import { expect, test, type Page } from './fixtures'
import { contactStatuses } from './contactStatusFixtures'
import { contactStatistics } from './contactStatisticsFixtures'
import {
  createDeferredApiRequests,
  type DeferredApiRequests,
} from './deferredApi'

const timestamp = '2026-09-11T10:00:00.000Z'
const permissions = [
  'admin-users.view',
  'admin-users.manage',
  'roles.view',
  'roles.manage',
  'permissions.view',
  'audit-log.view',
  'orders.view',
  'orders.manage',
  'payments.manage',
  'contacts.view',
  'contacts.manage',
]
const employee = {
  id: 1,
  name: 'Тестовый администратор',
  email: 'admin@example.test',
  status: 'active',
  last_login_at: timestamp,
  roles: [{ id: 1, name: 'Руководитель доступа', slug: 'administrator' }],
}
const role = {
  id: 1,
  name: 'Руководитель доступа',
  slug: 'administrator',
  description: 'Полный доступ',
  is_system: false,
  permissions: [
    {
      id: 1,
      name: 'Просмотр каталога',
      code: 'catalog.manage',
      description: null,
    },
  ],
}
const contact = {
  id: 1,
  type: 'callback',
  contact: {
    name: 'Иван Петров',
    phone: '+79990000000',
    email: 'ivan@example.test',
  },
  message: 'Перезвоните по наличию.',
  source: 'site',
  status: 'new',
  assignee: null,
  assigned_at: null,
  completed_at: null,
  created_at: timestamp,
}
const order = {
  id: 1,
  order_number: 'AC-20260911-A029',
  customer: {
    name: 'Иван Петров',
    phone: '+79990000000',
    email: 'ivan@example.test',
  },
  delivery_address: 'Москва',
  customer_comment: null,
  assignee: null,
  assigned_at: null,
  status: 'new',
  payment_status: 'not_paid',
  payment_amount: null,
  payment_method: null,
  payment_reference: null,
  total_amount: '1990.00',
  items: [],
  paid_at: null,
  completed_at: null,
  created_at: timestamp,
}
const pageOf = <T>(items: T[]) => ({
  data: items,
  meta: {
    current_page: 1,
    last_page: 1,
    per_page: 25,
    total: items.length,
    from: items.length ? 1 : null,
    to: items.length || null,
  },
})

type MockOptions = {
  grantedPermissions?: string[]
  failingPaths?: string[]
  deferredRequests?: DeferredApiRequests
}

async function mockApi(page: Page, options: MockOptions = {}): Promise<void> {
  const grantedPermissions = options.grantedPermissions ?? permissions
  const failingPaths = new Set(options.failingPaths ?? [])
  await page.route('**/sanctum/csrf-cookie', (route) =>
    route.fulfill({ status: 204 }),
  )
  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname.replace('/api/v1', '')
    await options.deferredRequests?.wait(path)
    if (failingPaths.has(path))
      return route.fulfill({
        status: 500,
        json: { error: { message: `Недоступен ресурс ${path}` } },
      })
    if (path === '/admin/notification-counts')
      return route.fulfill({
        json: {
          data: {
            ...(grantedPermissions.includes('orders.view')
              ? { orders: 1 }
              : {}),
            ...(grantedPermissions.includes('contacts.view')
              ? { contacts: 1 }
              : {}),
          },
        },
      })
    if (path === '/admin/order-assignees')
      return route.fulfill({
        json: { data: [{ id: 2, name: 'Менеджер заказов' }] },
      })
    if (path === '/admin/order-status-counts')
      return route.fulfill({
        json: { data: { new: 3, working: 0, shipped: 0 } },
      })
    if (path === '/admin/order-statistics')
      return route.fulfill({
        json: {
          data: orderStatistics(
            new URL(route.request().url()).searchParams.get('month') ??
              '2026-10',
          ),
        },
      })
    if (path === '/admin/auth/me')
      return route.fulfill({
        json: { data: { ...employee, permissions: grantedPermissions } },
      })
    if (path === '/admin/users') {
      const canManage = grantedPermissions.includes('admin-users.manage')
      return route.fulfill({
        json: pageOf([
          { ...employee, can_update: canManage, can_delete: canManage },
        ]),
      })
    }
    if (path === '/admin/users/roles')
      return route.fulfill({ json: { data: employee.roles } })
    if (path === '/admin/roles')
      return route.fulfill({ json: { data: [role] } })
    if (path === '/admin/roles/permissions' || path === '/admin/permissions')
      return route.fulfill({
        json: {
          data: role.permissions.map((permission) => ({
            ...permission,
            roles: [employee.roles[0]],
          })),
        },
      })
    if (path === '/admin/audit-logs')
      return route.fulfill({
        json: pageOf([
          {
            id: 1,
            action: 'auth.login',
            actor: { id: 1, name: employee.name },
            entity: null,
            metadata: null,
            details: [],
            occurred_at: timestamp,
          },
        ]),
      })
    if (path === '/admin/order-statuses')
      return route.fulfill({
        json: {
          data: [
            { code: 'new', name: 'Новый', sort_order: 1, is_terminal: false },
          ],
        },
      })
    if (path === '/admin/order-summaries')
      return route.fulfill({ json: pageOf([orderSummaryFixture(order)]) })
    if (path === '/admin/orders/1')
      return route.fulfill({ json: { data: order } })
    if (path === '/admin/orders/1/status-history')
      return route.fulfill({ json: pageOf([]) })
    if (path === '/admin/orders/1/comments')
      return route.fulfill({ json: pageOf([]) })
    if (path === '/admin/contact-workflow')
      return route.fulfill({
        json: { data: contactStatuses },
      })
    if (path === '/admin/contact-request-counts')
      return route.fulfill({
        json: { data: { new: 1, processing: 0, awaiting_client: 0 } },
      })
    if (path === '/admin/contact-statistics')
      return route.fulfill({
        json: {
          data: contactStatistics(url.searchParams.get('month') ?? '2026-10'),
        },
      })
    if (path === '/admin/contact-assignees')
      return route.fulfill({ json: { data: [{ id: 1, name: employee.name }] } })
    if (path === '/admin/contact-requests')
      return route.fulfill({ json: pageOf([contact]) })
    if (path === '/admin/contact-requests/1')
      return route.fulfill({ json: { data: contact } })
    if (path === '/admin/contact-requests/1/status-history')
      return route.fulfill({
        json: pageOf([
          {
            id: 1,
            from_status: 'new',
            to_status: 'new',
            actor: { id: 1, name: employee.name },
            occurred_at: timestamp,
          },
        ]),
      })
    if (path === '/admin/contact-requests/1/comments')
      return route.fulfill({
        json: pageOf([
          {
            id: 1,
            body: 'Внутренний комментарий',
            author: { id: 1, name: employee.name },
            created_at: timestamp,
          },
        ]),
      })
    return route.fulfill({
      status: 404,
      json: { error: { message: `Unhandled ${path}` } },
    })
  })
}

test('TASK-A029 routes render without serious accessibility violations', async ({
  page,
}) => {
  await mockApi(page)
  const routes = [
    ['/profile', 'Мой профиль'],
    ['/employees', 'Команда и доступ'],
    ['/roles', 'Команда и доступ'],
    ['/permissions', 'Команда и доступ'],
    ['/audit-log', 'Журнал аудита'],
    ['/orders', 'Заказы'],
    ['/contacts', 'Обращения'],
  ] as const
  for (const [path, heading] of routes) {
    await page.goto(path)
    await expect(
      page.getByRole('heading', { level: 1, name: heading }),
    ).toBeVisible()
    await page.waitForLoadState('networkidle')
    const results = await new AxeBuilder({ page }).analyze()
    expect(
      results.violations.filter((violation) =>
        ['serious', 'critical'].includes(violation.impact ?? ''),
      ),
    ).toEqual([])
  }
})

test('employee editor keeps keyboard close and opener focus', async ({
  page,
}) => {
  await mockApi(page)
  await page.goto('/employees')
  const opener = page.getByRole('button', { name: 'Добавить сотрудника' })
  await opener.click()
  await expect(
    page.getByRole('dialog', { name: 'Новый сотрудник' }),
  ).toBeVisible()
  await expect(
    page.getByText('Руководитель доступа', { exact: true }).last(),
  ).toBeVisible()
  await expect(page.getByRole('tooltip')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(opener).toBeFocused()
})

test('employee roles use backend names without a system-slug dictionary', async ({
  page,
}) => {
  await mockApi(page)
  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/employees')

    await expect(
      page
        .getByText('Руководитель доступа', { exact: true })
        .filter({ visible: true }),
    ).toHaveCount(1)
    await expect(page.getByText('Администратор', { exact: true })).toHaveCount(
      0,
    )

    await page.getByRole('button', { name: 'Добавить сотрудника' }).click()
    await expect(
      page
        .getByRole('dialog', { name: 'Новый сотрудник' })
        .getByText('Руководитель доступа', { exact: true }),
    ).toBeVisible()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
  }
})

test('contact detail exposes protected workflow and activity data without overflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await mockApi(page)
  await page.goto('/contacts')
  await page.getByRole('button', { name: 'Открыть обращение 1' }).click()
  const dialog = page.getByRole('dialog', { name: 'Обращение #1', exact: true })
  await expect(dialog).toBeVisible()
  await expect(
    dialog.getByRole('heading', { name: 'Обращение #1', exact: true }),
  ).toBeFocused()
  await expect(
    dialog.getByRole('button', { name: 'Начать обработку' }),
  ).toBeVisible()
  await expect(
    dialog.getByText('Внутренний комментарий', { exact: true }),
  ).toBeVisible()
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
})

test('employee mutations require the manage permission', async ({ page }) => {
  await mockApi(page, { grantedPermissions: ['admin-users.view'] })
  await page.goto('/employees')
  await expect(
    page.getByRole('heading', { level: 1, name: 'Команда и доступ' }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Добавить сотрудника' }),
  ).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: /(?:Редактировать|Удалить) сотрудника/ }),
  ).toHaveCount(0)
})

test('employee controls recover after retrying the role catalogue', async ({
  page,
  browserIssueGuard,
}) => {
  browserIssueGuard.allowApiError(500, '/api/v1/admin/users/roles')
  await mockApi(page)
  const deferredRequests = createDeferredApiRequests()
  const retryRequest = deferredRequests.defer('/admin/users/roles')
  let firstRequest = true
  await page.route('**/api/v1/admin/users/roles', async (route) => {
    if (firstRequest) {
      firstRequest = false
      return route.fulfill({ status: 500, json: {} })
    }
    await deferredRequests.wait('/admin/users/roles')
    return route.fulfill({ json: { data: employee.roles } })
  })

  await page.goto('/employees')
  const roleError = page
    .getByRole('status')
    .filter({ hasText: 'Редактирование сотрудников временно недоступно' })
  const addEmployee = page.getByRole('button', { name: 'Добавить сотрудника' })
  const retry = page.getByRole('button', { name: 'Повторить загрузку ролей' })
  await expect(roleError).toBeVisible()
  await expect(addEmployee).toBeDisabled()
  try {
    await retry.focus()
    await retry.press('Enter')
    await retryRequest.requested
    await expect(retry).toBeDisabled()
    await expect(addEmployee).toBeDisabled()
  } finally {
    retryRequest.release()
  }
  await expect(addEmployee).toBeEnabled()
  await expect(roleError).toHaveCount(0)
  await expect(page.getByLabel('Поиск сотрудников')).toBeFocused()
})

test('contact status changes are blocked when reference data is unavailable', async ({
  page,
  browserIssueGuard,
}) => {
  browserIssueGuard.allowApiError(500, '/api/v1/admin/contact-workflow')
  await mockApi(page, {
    failingPaths: ['/admin/contact-workflow'],
  })
  await page.goto('/contacts')
  await expect(page.getByRole('alert')).toContainText(
    'Смена статуса обращения временно недоступна',
  )
  await page.getByRole('button', { name: 'Открыть обращение 1' }).click()
  await expect(
    page.getByRole('button', { name: 'Начать обработку' }),
  ).toHaveCount(0)
  await expect(
    page
      .getByRole('dialog', { name: 'Обращение #1', exact: true })
      .getByLabel('Ответственный'),
  ).toBeVisible()
})

test('dependent controls wait for their reference data', async ({ page }) => {
  const deferredRequests = createDeferredApiRequests()
  await mockApi(page, { deferredRequests })

  const employeeRoles = deferredRequests.defer('/admin/users/roles')
  await page.goto('/employees')
  await employeeRoles.requested
  const employeeButton = page.getByRole('button', {
    name: 'Добавить сотрудника',
  })
  try {
    await expect(employeeButton).toBeDisabled()
    await expect(
      page.getByRole('button', {
        name: 'Удалить сотрудника Тестовый администратор',
      }),
    ).toBeEnabled()
  } finally {
    employeeRoles.release()
  }
  await expect(employeeButton).toBeEnabled()

  const rolePermissions = deferredRequests.defer('/admin/roles/permissions')
  await page.goto('/roles')
  await rolePermissions.requested
  const roleButton = page.getByRole('button', { name: 'Добавить роль' })
  await expect(roleButton).toBeDisabled()
  rolePermissions.release()
  await expect(roleButton).toBeEnabled()

  const orderStatuses = deferredRequests.defer('/admin/order-statuses')
  await page.goto('/orders')
  await orderStatuses.requested
  const orderStatusFilter = page.locator('[role="tab"][data-value=""]')
  await expect(orderStatusFilter).toBeDisabled()
  await page.getByRole('button', { name: 'Найти' }).click()
  await page
    .getByRole('button', { name: `Открыть заказ ${order.order_number}` })
    .click()
  await expect(
    page.getByRole('button', { name: 'Сохранить', exact: true }),
  ).toHaveCount(0)
  orderStatuses.release()
  await expect(orderStatusFilter).toBeEnabled()
  await expect(
    page.getByRole('button', { name: 'Сохранить', exact: true }),
  ).toBeVisible()

  const contactStatuses = deferredRequests.defer('/admin/contact-workflow')
  const contactAssignees = deferredRequests.defer('/admin/contact-assignees')
  await page.goto('/contacts')
  await contactStatuses.requested
  const contactStatusTabs = page.getByRole('tablist', {
    name: 'Статус обращения',
    exact: true,
  })
  const allContactsTab = contactStatusTabs.getByRole('tab', {
    name: 'Все',
    exact: true,
  })
  await expect(allContactsTab).toBeDisabled()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  contactStatuses.release()
  await contactAssignees.requested
  contactAssignees.release()
  await expect(allContactsTab).toBeEnabled()
  await page.getByRole('button', { name: 'Открыть обращение 1' }).click()
  const contactDialog = page.getByRole('dialog', {
    name: 'Обращение #1',
    exact: true,
  })
  await expect(contactDialog.getByLabel('Ответственный')).toBeVisible()
  await expect(
    contactDialog.getByRole('button', { name: 'Начать обработку' }),
  ).toBeEnabled()
})

test('initial detail failures remain visible', async ({
  page,
  browserIssueGuard,
}) => {
  browserIssueGuard.allowApiError(500, '/api/v1/admin/orders/1')
  browserIssueGuard.allowApiError(500, '/api/v1/admin/contact-requests/1')
  await mockApi(page, {
    failingPaths: ['/admin/orders/1', '/admin/contact-requests/1'],
  })
  await page.goto('/orders')
  await page
    .getByRole('button', { name: `Открыть заказ ${order.order_number}` })
    .click()
  await expect(page.getByRole('alert')).toContainText('/admin/orders/1')

  await page.goto('/contacts')
  await page.getByRole('button', { name: 'Открыть обращение 1' }).click()
  await expect(page.getByRole('alert')).toContainText(
    '/admin/contact-requests/1',
  )
})

test('audit date picker stays inside narrow viewports and restores focus', async ({
  page,
}) => {
  await mockApi(page)
  for (const width of [320, 640]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/audit-log')
    const input = page.getByLabel('Дата с', { exact: true })
    await input.focus()
    const dialog = page.getByRole('dialog', { name: 'Дата с: выбор даты' })
    await expect(dialog).toBeVisible()
    const box = await dialog.boundingBox()
    expect(box).not.toBeNull()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(width)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(input).toBeFocused()
  }
})
