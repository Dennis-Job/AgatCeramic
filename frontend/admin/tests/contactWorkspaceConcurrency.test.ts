import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { effectScope, nextTick } from 'vue'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useContactsWorkspace } from '../src/features/contacts/composables/useContactsWorkspace'
import type {
  Contact,
  ContactComment,
  ContactHistory,
  ContactStatus,
} from '../src/features/contacts/types/contact.types'
import type { PaginatedResponse } from '../src/services/pagination'
import { useAuthStore } from '../src/stores/auth'

const api = vi.hoisted(() => ({
  getContacts: vi.fn(),
  getContact: vi.fn(),
  getContactStatuses: vi.fn(),
  getContactStatusCounts: vi.fn(),
  getContactAssignees: vi.fn(),
  getContactHistory: vi.fn(),
  getContactComments: vi.fn(),
  updateContactStatus: vi.fn(),
  assignContact: vi.fn(),
  addContactComment: vi.fn(),
}))
vi.mock('../src/features/contacts/services/contacts', () => api)
vi.mock('../src/features/notifications/services/notificationChanges', () => ({
  notifyAdminNotificationsChanged: vi.fn(),
}))

const contact = (id = 42): Contact => ({
  id,
  type: 'callback',
  contact: { name: `Тест ${id}`, phone: '+79991234567', email: null },
  message: null,
  source: 'site',
  status: 'new',
  assigned_at: null,
  completed_at: null,
  created_at: '2026-12-28T10:00:00Z',
})
const comment: ContactComment = {
  id: 100,
  body: 'Синтетический комментарий',
  author: { id: 7, name: 'Тестовый менеджер' },
  created_at: '2026-12-28T10:01:00Z',
}
const catalog: ContactStatus[] = [
  {
    code: 'new',
    name: 'Новое',
    is_terminal: false,
    allowed_transitions: ['processing'],
  },
  {
    code: 'processing',
    name: 'В обработке',
    is_terminal: false,
    allowed_transitions: [],
  },
]
function page<T>(data: T[] = [], currentPage = 1): PaginatedResponse<T> {
  return {
    data,
    meta: { current_page: currentPage, last_page: 3, per_page: 25, total: 60 },
  }
}
let scope: ReturnType<typeof effectScope>
let workspace: ReturnType<typeof useContactsWorkspace>

beforeEach(() => {
  vi.resetAllMocks()
  setActivePinia(createPinia())
  useAuthStore().user = {
    id: 7,
    name: 'Тестовый менеджер',
    email: 'manager@example.test',
    status: 'active',
    last_login_at: null,
    permissions: ['contacts.view', 'contacts.manage'],
  }
  api.getContacts.mockResolvedValue(page<Contact>())
  api.getContact.mockImplementation(async (id: number) => contact(id))
  api.getContactStatuses.mockResolvedValue(catalog)
  api.getContactAssignees.mockResolvedValue([
    { id: 7, name: 'Тестовый менеджер' },
  ])
  api.getContactStatusCounts.mockResolvedValue({
    new: 2,
    processing: 3,
    awaiting_client: 1,
  })
  api.getContactHistory.mockResolvedValue(page<ContactHistory>())
  api.getContactComments.mockResolvedValue(page<ContactComment>())
  api.addContactComment.mockResolvedValue(comment)
  scope = effectScope()
  workspace = scope.run(() => useContactsWorkspace())!
})
afterEach(() => scope.stop())

async function ready() {
  await workspace.initialize()
  await workspace.select(contact())
}

test.each(['resolve', 'reject'] as const)(
  'an older detail %s cannot replace the next contact or finish its loading state',
  async (outcome) => {
    const older = Promise.withResolvers<Contact>()
    const newer = Promise.withResolvers<Contact>()
    api.getContact
      .mockReturnValueOnce(older.promise)
      .mockReturnValueOnce(newer.promise)
    const first = workspace.select(contact())
    const second = workspace.select(contact(43))
    if (outcome === 'resolve') older.resolve(contact())
    else older.reject(new Error('Устаревшая ошибка карточки'))
    await first
    expect(workspace.detailLoading.value).toBe(true)
    expect(workspace.detailError.value).toBe('')
    expect(workspace.selected.value).toBeNull()
    newer.resolve(contact(43))
    await second
    expect(workspace.selected.value?.id).toBe(43)
    expect(workspace.detailLoading.value).toBe(false)
    expect(api.getContactHistory).toHaveBeenCalledTimes(1)
  },
)

test.each(['resolve', 'reject'] as const)(
  'an older activity %s cannot replace the current complete snapshot',
  async (outcome) => {
    const older = Promise.withResolvers<PaginatedResponse<ContactComment>>()
    api.getContactComments.mockReturnValueOnce(older.promise)
    const first = workspace.select(contact())
    await flushPromises()
    await workspace.select(contact(43))
    if (outcome === 'resolve') older.resolve(page([comment]))
    else older.reject(new Error('Устаревшая ошибка комментариев'))
    await first
    expect(workspace.selected.value?.id).toBe(43)
    expect(workspace.comments.items).toEqual([])
    expect(workspace.detailError.value).toBe('')
  },
)

test('assignee failure keeps the draft, allows retry, and shares the command lock', async () => {
  await ready()
  workspace.commentBody.value = comment.body
  const pending = Promise.withResolvers<void>()
  api.assignContact.mockReturnValueOnce(pending.promise)
  const first = workspace.changeAssignee('7')
  await workspace.changeAssignee('')
  await workspace.changeStatus('processing')
  await workspace.submitComment()
  expect(api.assignContact).toHaveBeenCalledTimes(1)
  expect(api.updateContactStatus).not.toHaveBeenCalled()
  expect(api.addContactComment).not.toHaveBeenCalled()
  pending.reject(new Error('Назначение недоступно'))
  await first
  expect(workspace.actionError.value).toBe('Назначение недоступно')
  expect(workspace.saving.value).toBe(false)
  expect(workspace.commentBody.value).toBe(comment.body)
  await workspace.changeAssignee('')
  expect(api.assignContact).toHaveBeenLastCalledWith(42, null)
  expect(workspace.actionError.value).toBe('')
  expect(workspace.commentBody.value).toBe(comment.body)
})

test('comment failure keeps its body for retry and blocks other commands until completion', async () => {
  await ready()
  workspace.commentBody.value = comment.body
  const pending = Promise.withResolvers<ContactComment>()
  api.addContactComment.mockReturnValueOnce(pending.promise)
  const first = workspace.submitComment()
  await workspace.submitComment()
  await workspace.changeAssignee('7')
  await workspace.changeStatus('processing')
  expect(api.addContactComment).toHaveBeenCalledTimes(1)
  expect(api.assignContact).not.toHaveBeenCalled()
  expect(api.updateContactStatus).not.toHaveBeenCalled()
  pending.reject(new Error('Комментарий не сохранён'))
  await first
  expect(workspace.commentBody.value).toBe(comment.body)
  expect(workspace.actionError.value).toBe('Комментарий не сохранён')
  expect(workspace.saving.value).toBe(false)
  api.getContactComments.mockResolvedValueOnce(page([comment]))
  await workspace.submitComment()
  expect(api.addContactComment).toHaveBeenCalledTimes(2)
  expect(workspace.commentBody.value).toBe('')
  expect(workspace.actionError.value).toBe('')
  expect(workspace.comments.items).toEqual([comment])
})

test('a saved comment survives read failure and retry reads without duplicating its POST', async () => {
  await ready()
  workspace.commentBody.value = comment.body
  api.getContactComments.mockRejectedValueOnce(
    new Error('Список комментариев недоступен'),
  )
  await workspace.submitComment()
  expect(workspace.commentBody.value).toBe('')
  expect(workspace.actionError.value).toBe('')
  expect(workspace.comments.savedComment).toEqual(comment)
  expect(workspace.comments.error).toBe('Список комментариев недоступен')
  await workspace.submitComment()
  api.getContactComments.mockResolvedValueOnce(page([comment], 3))
  await workspace.comments.reload()
  expect(api.addContactComment).toHaveBeenCalledTimes(1)
  expect(workspace.comments.savedComment).toBeNull()
  expect(workspace.comments.items).toEqual([comment])
  expect(workspace.comments.error).toBe('')
})

test('view-only access cannot assign or comment and does not request the assignee catalog', async () => {
  useAuthStore().user!.permissions = ['contacts.view']
  await ready()
  workspace.commentBody.value = comment.body
  await workspace.changeAssignee('7')
  await workspace.submitComment()
  expect(api.getContactAssignees).not.toHaveBeenCalled()
  expect(api.assignContact).not.toHaveBeenCalled()
  expect(api.addContactComment).not.toHaveBeenCalled()
  expect(workspace.canAssign.value).toBe(false)
})

test.each(['assignee', 'comment'] as const)(
  'an older failed %s command cannot replace the next contact error or busy state',
  async (command) => {
    await ready()
    workspace.commentBody.value = comment.body
    const older = Promise.withResolvers<never>()
    if (command === 'assignee')
      api.assignContact.mockReturnValueOnce(older.promise)
    else api.addContactComment.mockReturnValueOnce(older.promise)
    const first =
      command === 'assignee'
        ? workspace.changeAssignee('7')
        : workspace.submitComment()
    await workspace.select(contact(43))
    workspace.commentBody.value = 'Черновик нового обращения'
    const newer = Promise.withResolvers<void>()
    api.assignContact.mockReturnValueOnce(newer.promise)
    const second = workspace.changeAssignee('7')
    older.reject(new Error('Устаревший отказ команды'))
    await first
    expect(workspace.selected.value?.id).toBe(43)
    expect(workspace.actionError.value).toBe('')
    expect(workspace.saving.value).toBe(true)
    expect(workspace.commentBody.value).toBe('Черновик нового обращения')
    newer.resolve()
    await second
    expect(workspace.saving.value).toBe(false)
  },
)

test('status and assignee commands reload the latest requested filters and page', async () => {
  await ready()
  const pending = Promise.withResolvers<void>()
  api.assignContact.mockReturnValueOnce(pending.promise)
  const assigning = workspace.changeAssignee('7')
  workspace.type.value = 'email'
  workspace.status.value = 'processing'
  workspace.assigneeFilter.value = 'unassigned'
  await nextTick()
  await workspace.load(2)
  pending.resolve()
  await assigning
  expect(api.getContacts).toHaveBeenLastCalledWith(
    expect.objectContaining({
      type: 'email',
      status: 'processing',
      unassigned: true,
    }),
    { page: 2 },
  )
  await workspace.changeStatus('processing')
  expect(api.getContacts).toHaveBeenLastCalledWith(
    expect.objectContaining({
      type: 'email',
      status: 'processing',
      unassigned: true,
    }),
    { page: 2 },
  )
})

test('disposal ignores in-flight detail and counts responses', async () => {
  await ready()
  const detail = Promise.withResolvers<Contact>()
  const counts = Promise.withResolvers<{
    new: number
    processing: number
    awaiting_client: number
  }>()
  api.getContact.mockReturnValueOnce(detail.promise)
  api.getContactStatusCounts.mockReturnValueOnce(counts.promise)
  const selecting = workspace.select(contact(43))
  const refreshing = workspace.refreshStatusCounts()
  scope.stop()
  detail.resolve(contact(43))
  counts.resolve({ new: 99, processing: 99, awaiting_client: 99 })
  await Promise.all([selecting, refreshing])
  expect(workspace.selected.value).toBeNull()
  expect(workspace.statusCounts.value?.new).toBe(2)
})

test('a disposed initialization cannot publish catalogs or start subsequent requests', async () => {
  const statuses = Promise.withResolvers<ContactStatus[]>()
  api.getContactStatuses.mockReturnValueOnce(statuses.promise)
  const initializing = workspace.initialize()
  scope.stop()
  statuses.resolve(catalog)
  await initializing
  expect(workspace.statuses.value).toEqual([])
  expect(workspace.statusReady.value).toBe(false)
  expect(api.getContactAssignees).not.toHaveBeenCalled()
  expect(api.getContacts).not.toHaveBeenCalled()
})

test('concurrent initialization shares one request set and a settled failure can be retried', async () => {
  const statuses = Promise.withResolvers<ContactStatus[]>()
  api.getContactStatuses.mockReturnValueOnce(statuses.promise)
  const first = workspace.initialize()
  const second = workspace.initialize()
  expect(second).toBe(first)
  expect(api.getContactStatuses).toHaveBeenCalledTimes(1)
  expect(api.getContactStatusCounts).toHaveBeenCalledTimes(1)
  statuses.reject(new Error('Справочник недоступен'))
  await Promise.all([first, second])
  expect(workspace.statusReady.value).toBe(false)
  expect(workspace.statusError.value).toBe('Справочник недоступен')
  expect(workspace.statuses.value).toEqual([])
  expect(api.getContactAssignees).toHaveBeenCalledTimes(1)
  expect(api.getContacts).toHaveBeenCalledTimes(1)

  await workspace.initialize()
  expect(api.getContactStatuses).toHaveBeenCalledTimes(2)
  expect(api.getContactStatusCounts).toHaveBeenCalledTimes(2)
  expect(api.getContactAssignees).toHaveBeenCalledTimes(2)
  expect(api.getContacts).toHaveBeenCalledTimes(1)
  expect(workspace.statusReady.value).toBe(true)
  expect(workspace.statusError.value).toBe('')
  expect(workspace.statuses.value).toEqual(catalog)
})
