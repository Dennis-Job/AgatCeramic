import { createPinia, setActivePinia } from 'pinia'
import { effectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { useEmployeesWorkspace } from '../src/features/employees/composables/useEmployeesWorkspace'
import type {
  Employee,
  EmployeePage,
} from '../src/features/employees/types/employee.types'
import { useAuthStore } from '../src/stores/auth'

const api = vi.hoisted(() => ({
  getEmployees: vi.fn(),
  getEmployeeRoles: vi.fn(),
  saveEmployee: vi.fn(),
  deleteEmployee: vi.fn(),
  replace: vi.fn(),
}))
vi.mock('../src/features/employees/services/employees', () => api)
vi.mock('vue-router', () => ({ useRouter: () => ({ replace: api.replace }) }))

const role = { id: 3, name: 'Менеджер', slug: 'manager' }
const employee = (id: number): Employee => ({
  id,
  name: `Сотрудник ${id}`,
  email: `employee${id}@example.test`,
  status: 'active',
  last_login_at: null,
  roles: [role],
  can_update: true,
  can_delete: true,
})
const page = (id: number): EmployeePage => ({
  data: [employee(id)],
  meta: { current_page: 1, last_page: 1, per_page: 50, total: 1 },
})
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

let scope: ReturnType<typeof effectScope>
let workspace: ReturnType<typeof useEmployeesWorkspace>

beforeEach(() => {
  vi.resetAllMocks()
  setActivePinia(createPinia())
  useAuthStore().user = {
    ...employee(7),
    permissions: ['admin-users.view', 'admin-users.manage'],
  }
  api.getEmployeeRoles.mockResolvedValue([role])
  api.getEmployees.mockResolvedValue(page(1))
  api.saveEmployee.mockResolvedValue(employee(2))
  api.deleteEmployee.mockResolvedValue(undefined)
  scope = effectScope()
  workspace = scope.run(useEmployeesWorkspace)!
})
afterEach(() => scope.stop())

describe('employee list request ownership', () => {
  test.each(['search', 'status', 'retry'] as const)(
    '%s keeps the latest result when the older success arrives last',
    async (filter) => {
      const first = deferred<EmployeePage>()
      const latest = deferred<EmployeePage>()
      api.getEmployees
        .mockReturnValueOnce(first.promise)
        .mockReturnValueOnce(latest.promise)
      workspace.search.value = 'A'
      const oldLoad = workspace.load()
      if (filter === 'search') workspace.search.value = 'B'
      if (filter === 'status') workspace.status.value = 'blocked'
      const newLoad = workspace.load()
      expect(api.getEmployees).toHaveBeenLastCalledWith(
        filter === 'search' ? 'B' : 'A',
        filter === 'status' ? 'blocked' : '',
      )
      latest.resolve(page(2))
      await newLoad
      first.resolve(page(1))
      await oldLoad
      expect(workspace.employees.value).toEqual(page(2).data)
      expect(workspace.error.value).toBe('')
      expect(workspace.loading.value).toBe(false)
    },
  )

  test.each(['success', 'error'])(
    'an older %s cannot end the current loading state',
    async (outcome) => {
      const first = deferred<EmployeePage>()
      const latest = deferred<EmployeePage>()
      api.getEmployees
        .mockReturnValueOnce(first.promise)
        .mockReturnValueOnce(latest.promise)
      const oldLoad = workspace.load()
      const newLoad = workspace.load()
      if (outcome === 'success') first.resolve(page(1))
      else first.reject(new Error('Старый отказ'))
      await oldLoad
      expect(workspace.loading.value).toBe(true)
      expect(workspace.error.value).toBe('')
      expect(workspace.employees.value).toEqual([])
      latest.resolve(page(2))
      await newLoad
      expect(workspace.employees.value).toEqual(page(2).data)
      expect(workspace.loading.value).toBe(false)
    },
  )

  test.each(['success', 'error'])(
    'an older error cannot overwrite the latest %s',
    async (outcome) => {
      const first = deferred<EmployeePage>()
      const latest = deferred<EmployeePage>()
      api.getEmployees
        .mockReturnValueOnce(first.promise)
        .mockReturnValueOnce(latest.promise)
      const oldLoad = workspace.load()
      const newLoad = workspace.load()
      if (outcome === 'success') latest.resolve(page(2))
      else latest.reject(new Error('Актуальный отказ'))
      await newLoad
      first.reject(new Error('Старый отказ'))
      await oldLoad
      expect(workspace.error.value).toBe(
        outcome === 'success' ? '' : 'Актуальный отказ',
      )
      expect(workspace.employees.value).toEqual(
        outcome === 'success' ? page(2).data : [],
      )
      expect(workspace.loading.value).toBe(false)
    },
  )

  test('a current failure clears on retry and non-Error failures have a fallback', async () => {
    api.getEmployees.mockRejectedValueOnce('failure')
    await workspace.load()
    expect(workspace.error.value).toBe('Не удалось загрузить сотрудников.')
    const pending = deferred<EmployeePage>()
    api.getEmployees.mockReturnValueOnce(pending.promise)
    const retry = workspace.load()
    expect(workspace.error.value).toBe('')
    expect(workspace.loading.value).toBe(true)
    pending.resolve(page(2))
    await retry
    expect(workspace.employees.value).toEqual(page(2).data)
    expect(workspace.loading.value).toBe(false)
  })

  test.each(['success', 'error'])(
    'disposed workspaces ignore pending %s and refuse new list requests',
    async (outcome) => {
      const pending = deferred<EmployeePage>()
      api.getEmployees.mockReturnValueOnce(pending.promise)
      const load = workspace.load()
      scope.stop()
      if (outcome === 'success') pending.resolve(page(1))
      else pending.reject(new Error('Поздний отказ'))
      await load
      await workspace.load()
      expect(api.getEmployees).toHaveBeenCalledTimes(1)
      expect(workspace.employees.value).toEqual([])
      expect(workspace.error.value).toBe('')
      expect(workspace.loading.value).toBe(true)
    },
  )
})

describe('employee list refresh after mutations', () => {
  test.each(['create', 'edit', 'delete'] as const)(
    '%s reloads current filters and supersedes a pending search',
    async (action) => {
      await workspace.loadRoles()
      const old = deferred<EmployeePage>()
      api.getEmployees.mockReturnValueOnce(old.promise)
      const oldLoad = workspace.load()
      workspace.search.value = 'Актуальный поиск'
      workspace.status.value = 'blocked'
      if (action === 'delete') {
        workspace.openDelete(employee(1))
        await workspace.remove()
        expect(api.deleteEmployee).toHaveBeenCalledWith(1)
        expect(workspace.deleting.value).toBeNull()
      } else {
        workspace.openForm(action === 'edit' ? employee(1) : null)
        workspace.form.value = { ...employee(2), role_ids: [role.id] }
        await workspace.submit()
        expect(api.saveEmployee).toHaveBeenCalledWith(
          action === 'edit' ? 1 : null,
          action === 'edit'
            ? expect.not.objectContaining({ role_ids: expect.anything() })
            : expect.objectContaining({ role_ids: [role.id] }),
        )
        expect(workspace.isFormOpen.value).toBe(false)
      }
      expect(api.getEmployees).toHaveBeenLastCalledWith(
        'Актуальный поиск',
        'blocked',
      )
      old.resolve(page(9))
      await oldLoad
      expect(workspace.employees.value).toEqual(page(1).data)
      expect(workspace.error.value).toBe('')
      expect(workspace.loading.value).toBe(false)
    },
  )

  test.each(['save', 'delete'])(
    'a pending %s finishing after disposal cannot fetch the list',
    async (action) => {
      await workspace.loadRoles()
      const pending = deferred<Employee>()
      let mutation: Promise<void>
      if (action === 'save') {
        api.saveEmployee.mockReturnValueOnce(pending.promise)
        workspace.openForm(employee(1))
        mutation = workspace.submit()
      } else {
        api.deleteEmployee.mockReturnValueOnce(pending.promise)
        workspace.openDelete(employee(1))
        mutation = workspace.remove()
      }
      scope.stop()
      pending.resolve(employee(1))
      await mutation
      expect(api.getEmployees).not.toHaveBeenCalled()
    },
  )

  test('changing own password logs out and navigates to login without reloading employees', async () => {
    await workspace.loadRoles()
    const logout = vi.spyOn(useAuthStore(), 'logout').mockResolvedValue()
    workspace.openForm(employee(7))
    workspace.form.value.password = 'synthetic-new-password'
    workspace.form.value.password_confirmation = 'synthetic-new-password'
    await workspace.submit()
    expect(logout).toHaveBeenCalledOnce()
    expect(api.replace).toHaveBeenCalledWith({
      name: 'login',
      query: { password_changed: '1' },
    })
    expect(api.getEmployees).not.toHaveBeenCalled()
    expect(workspace.saving.value).toBe(false)
  })

  test('view-only permissions prevent mutations and role loading', async () => {
    useAuthStore().user!.permissions = ['admin-users.view']
    await workspace.initialize()
    workspace.openForm()
    workspace.openForm(employee(1))
    workspace.openDelete(employee(1))
    await workspace.submit()
    await workspace.remove()
    expect(api.getEmployees).toHaveBeenCalledOnce()
    expect(api.getEmployeeRoles).not.toHaveBeenCalled()
    expect(api.saveEmployee).not.toHaveBeenCalled()
    expect(api.deleteEmployee).not.toHaveBeenCalled()
  })
})
