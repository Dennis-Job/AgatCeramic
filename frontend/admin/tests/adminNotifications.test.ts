import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { effectScope, type EffectScope } from 'vue'
import { useAuthStore } from '../src/stores/auth'
import { useAdminNotifications } from '../src/features/notifications/composables/useAdminNotifications'
import { ApiError } from '../src/services/apiError'
import type { Contact } from '../src/features/contacts/types/contact.types'
import type { Order } from '../src/features/orders/types/order.types'
import type { PaginatedResponse } from '../src/services/pagination'
import { notifyAdminNotificationsChanged } from '../src/features/notifications/services/notificationChanges'

const api = vi.hoisted(() => ({
  getNotificationCounts: vi.fn(),
  getContacts: vi.fn(),
  getOrders: vi.fn(),
}))
vi.mock('../src/features/notifications/services/notificationCounts', () => ({
  getNotificationCounts: api.getNotificationCounts,
}))
vi.mock('../src/features/contacts/services/contacts', () => ({
  getContacts: api.getContacts,
}))
vi.mock('../src/features/orders/services/orders', () => ({
  getOrders: api.getOrders,
}))

const contacts: Contact[] = ['callback', 'email', 'partner'].map((type, i) => ({
  id: i + 1,
  type: type as Contact['type'],
  contact: { name: 'Покупатель', phone: '+79991234567', email: null },
  message: null,
  source: 'site',
  status: 'new',
  assigned_at: null,
  completed_at: null,
  created_at: '2026-10-21T10:00:00Z',
}))
const order: Order = {
  assignee: null,
  assigned_at: null,
  id: 42,
  order_number: 'AG-42',
  customer: { name: 'Покупатель', phone: '+79991234567', email: null },
  delivery_address: 'Тестовый адрес',
  customer_comment: null,
  status: 'new',
  payment_status: 'unpaid',
  payment_amount: null,
  payment_method: null,
  payment_reference: null,
  total_amount: '1000.00',
  items: [],
  paid_at: null,
  completed_at: null,
  created_at: '2026-10-21T10:00:00Z',
}
function page<T>(data: T[], total: number): PaginatedResponse<T> {
  return {
    data,
    meta: { current_page: 1, last_page: 2, per_page: 5, total },
  }
}
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((finish) => {
    resolve = finish
  })
  return { promise, resolve }
}
function authorize(permissions = ['contacts.view', 'orders.view'], id = 1) {
  useAuthStore().user = {
    id,
    name: 'Сотрудник',
    email: 'admin@example.test',
    status: 'active',
    last_login_at: null,
    permissions,
  }
}
let scopes: EffectScope[] = []
function start() {
  const scope = effectScope()
  scopes.push(scope)
  return { scope, state: scope.run(() => useAdminNotifications())! }
}
beforeEach(() => {
  setActivePinia(createPinia())
  vi.resetAllMocks()
  vi.useFakeTimers()
  api.getNotificationCounts.mockResolvedValue({ contacts: 8, orders: 12 })
  api.getContacts.mockResolvedValue(page(contacts, 8))
  api.getOrders.mockResolvedValue(page([order], 12))
})
afterEach(() => {
  scopes.forEach((scope) => scope.stop())
  scopes = []
  vi.useRealTimers()
})

test('polls one summary every 30 seconds with no list requests outside the workspace', async () => {
  authorize()
  const { state, scope } = start()
  await flushPromises()
  expect(api.getNotificationCounts).toHaveBeenCalledTimes(1)
  expect(state.total.value).toBe(20)
  api.getNotificationCounts.mockResolvedValue({ contacts: 9, orders: 12 })
  await vi.advanceTimersByTimeAsync(60_000)
  expect(api.getNotificationCounts).toHaveBeenCalledTimes(3)
  expect(state.total.value).toBe(21)
  expect(api.getContacts).not.toHaveBeenCalled()
  expect(api.getOrders).not.toHaveBeenCalled()
  scope.stop()
  await vi.advanceTimersByTimeAsync(60_000)
  expect(api.getNotificationCounts).toHaveBeenCalledTimes(3)
})

test('loads and polls only the selected list, and stops list reads on leaving', async () => {
  authorize()
  const { state } = start()
  await state.setActiveSection('orders')
  expect(api.getOrders).toHaveBeenCalledWith(
    { status: 'new' },
    { perPage: 5 },
    expect.any(AbortSignal),
  )
  expect(state.orders.value).toEqual([order])
  expect(api.getContacts).not.toHaveBeenCalled()
  await state.setActiveSection('contacts')
  expect(api.getContacts).toHaveBeenCalledTimes(1)
  expect(state.contacts.value).toEqual(contacts)
  expect(state.orders.value).toEqual([])
  await vi.advanceTimersByTimeAsync(30_000)
  expect(api.getContacts).toHaveBeenCalledTimes(2)
  expect(api.getOrders).toHaveBeenCalledTimes(1)
  await state.setActiveSection(undefined)
  expect(state.contacts.value).toEqual([])
  await vi.advanceTimersByTimeAsync(30_000)
  expect(api.getNotificationCounts).toHaveBeenCalledTimes(3)
  expect(api.getContacts).toHaveBeenCalledTimes(2)
  expect(api.getOrders).toHaveBeenCalledTimes(1)
})

test('updates counters immediately after a status save and ignores the earlier response', async () => {
  authorize()
  const pending = deferred<{ contacts: number; orders: number }>()
  api.getNotificationCounts.mockReturnValueOnce(pending.promise)
  const { state } = start()
  api.getNotificationCounts.mockResolvedValueOnce({ contacts: 7, orders: 12 })
  notifyAdminNotificationsChanged()
  await flushPromises()
  expect(state.total.value).toBe(19)
  pending.resolve({ contacts: 8, orders: 12 })
  await flushPromises()
  expect(state.total.value).toBe(19)
  expect(api.getContacts).not.toHaveBeenCalled()
  expect(api.getOrders).not.toHaveBeenCalled()
})

test('refreshes the active list after a save and returns to a valid page if it shrinks', async () => {
  authorize()
  const { state } = start()
  await state.setActiveSection('contacts')
  await state.setPage('contacts', 2)
  expect(api.getContacts).toHaveBeenLastCalledWith(
    { status: 'new' },
    { page: 2, perPage: 5 },
    expect.any(AbortSignal),
  )
  api.getContacts.mockResolvedValue({
    data: contacts,
    meta: { current_page: 1, last_page: 1, per_page: 5, total: 3 },
  })
  api.getNotificationCounts.mockResolvedValue({ contacts: 3, orders: 12 })
  notifyAdminNotificationsChanged()
  await flushPromises()
  expect(api.getContacts).toHaveBeenLastCalledWith(
    { status: 'new' },
    { perPage: 5 },
    expect.any(AbortSignal),
  )
  expect(state.meta.value.current_page).toBe(1)
  expect(state.total.value).toBe(15)
  expect(api.getOrders).not.toHaveBeenCalled()
})

test('drops a delayed list response after switching or leaving', async () => {
  authorize()
  const { state } = start()
  const pending = deferred<PaginatedResponse<Order>>()
  api.getOrders.mockReturnValueOnce(pending.promise)
  const first = state.setActiveSection('orders')
  await state.setActiveSection('contacts')
  pending.resolve(page([order], 12))
  await first
  expect(state.orders.value).toEqual([])
  expect(state.contacts.value).toEqual(contacts)

  const leaving = deferred<PaginatedResponse<Contact>>()
  api.getContacts.mockReturnValueOnce(leaving.promise)
  const last = state.refresh()
  await state.setActiveSection(undefined)
  leaving.resolve(page(contacts, 8))
  await last
  expect(state.contacts.value).toEqual([])
  expect(state.loading.value).toBe(false)
})

test('enforces separate list permissions and skips the summary without permissions', async () => {
  authorize(['contacts.view'])
  api.getNotificationCounts.mockResolvedValue({ contacts: 8 })
  const { state } = start()
  await state.setActiveSection('orders')
  await state.setActiveSection('contacts')
  expect(state.total.value).toBe(8)
  expect(api.getOrders).not.toHaveBeenCalled()
  expect(api.getContacts).toHaveBeenCalledTimes(1)
  useAuthStore().user!.permissions = []
  await vi.advanceTimersByTimeAsync(30_000)
  expect(state.total.value).toBe(0)
  expect(state.contacts.value).toEqual([])
  expect(api.getNotificationCounts).toHaveBeenCalledTimes(1)
  expect(api.getContacts).toHaveBeenCalledTimes(1)
})

test('does not overlap slow requests with periodic refreshes', async () => {
  authorize()
  const counts = deferred<{ contacts: number }>()
  const rows = deferred<PaginatedResponse<Contact>>()
  api.getNotificationCounts.mockReturnValueOnce(counts.promise)
  api.getContacts.mockReturnValueOnce(rows.promise)
  const { state } = start()
  const selected = state.setActiveSection('contacts')
  await vi.advanceTimersByTimeAsync(60_000)
  expect(api.getNotificationCounts).toHaveBeenCalledTimes(1)
  expect(api.getContacts).toHaveBeenCalledTimes(1)
  expect(state.loading.value).toBe(true)
  counts.resolve({ contacts: 8 })
  rows.resolve(page(contacts, 8))
  await selected
  expect(state.loading.value).toBe(false)
})

test('a list error preserves the summary and manual retry updates both', async () => {
  authorize()
  const { state } = start()
  api.getOrders.mockRejectedValueOnce(new Error('Недоступно'))
  await state.setActiveSection('orders')
  expect(state.error.value).toBe('Не удалось загрузить заказы.')
  expect(state.orders.value).toEqual([])
  expect(state.total.value).toBe(20)
  api.getNotificationCounts.mockResolvedValueOnce({ contacts: 7, orders: 12 })
  await state.refresh()
  expect(state.error.value).toBe('')
  expect(state.orders.value).toEqual([order])
  expect(state.total.value).toBe(19)
  expect(api.getNotificationCounts).toHaveBeenCalledTimes(2)
})

test('retains existing counts after a temporary failure and clears them after a permission rejection', async () => {
  authorize()
  const { state } = start()
  await flushPromises()
  api.getNotificationCounts.mockRejectedValueOnce(new Error('Недоступно'))
  await vi.advanceTimersByTimeAsync(30_000)
  expect(state.total.value).toBe(20)
  api.getNotificationCounts.mockRejectedValueOnce(
    new ApiError('Forbidden', 403, 'forbidden'),
  )
  await vi.advanceTimersByTimeAsync(30_000)
  expect(state.total.value).toBe(0)
})

test.each([
  'logout',
  'different user',
  'same user relogin',
  'permission revocation',
  'other permission change',
  'unmount',
])('ignores late counts and list results after %s', async (change) => {
  authorize()
  const counts = deferred<{ contacts: number }>()
  const rows = deferred<PaginatedResponse<Contact>>()
  api.getNotificationCounts.mockReturnValueOnce(counts.promise)
  api.getContacts.mockReturnValueOnce(rows.promise)
  const { state, scope } = start()
  const selected = state.setActiveSection('contacts')
  api.getNotificationCounts.mockResolvedValue({})
  api.getContacts.mockResolvedValue(page([], 0))
  if (change === 'logout') useAuthStore().user = null
  if (change === 'different user') authorize(undefined, 2)
  if (change === 'same user relogin') {
    useAuthStore().user = null
    authorize()
  }
  if (change === 'permission revocation') useAuthStore().user!.permissions = []
  if (change === 'other permission change')
    useAuthStore().user!.permissions.push('products.view')
  if (change === 'unmount') scope.stop()
  expect(state.contacts.value).toEqual([])
  expect(state.total.value).toBe(0)
  counts.resolve({ contacts: 8 })
  rows.resolve(page(contacts, 8))
  await selected
  await flushPromises()
  expect(state.contacts.value).toEqual([])
  expect(state.total.value).toBe(0)
  expect(state.loading.value).toBe(false)
})
