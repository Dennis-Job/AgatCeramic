import { computed } from 'vue'
import { useAuthStore } from '../../../stores/auth'
import type { Contact } from '../types/contact.types'
import { useContactsList } from './useContactsList'
import { useContactSelection } from './useContactSelection'
import { useContactDictionaries } from './useContactDictionaries'
import { useContactActions } from './useContactActions'

export const contactTypeOptions = [
  { label: 'Все типы', value: '' },
  { label: 'Обратный звонок', value: 'callback' },
  { label: 'Email', value: 'email' },
  { label: 'Партнёр', value: 'partner' },
]

export function useContactsWorkspace() {
  const auth = useAuthStore()
  const canManage = computed(() => auth.hasPermission('contacts.manage'))
  const list = useContactsList()
  const selection = useContactSelection()
  const dictionaries = useContactDictionaries(canManage, selection.selected)
  const actions = useContactActions({
    canManage,
    dictionaries,
    selection,
    reloadList: list.reload,
    refreshStatusCounts: list.refreshStatusCounts,
  })
  let initialization: Promise<void> | undefined

  function initialize(): Promise<void> {
    if (!selection.isActive()) return Promise.resolve()
    if (!initialization) {
      initialization = initializeWorkspace().finally(() => {
        initialization = undefined
      })
    }
    return initialization
  }

  async function initializeWorkspace(): Promise<void> {
    const countsRefresh = list.refreshStatusCounts()
    await dictionaries.initialize()
    await Promise.all([list.loadInitial(), countsRefresh])
  }

  function select(contact: Pick<Contact, 'id'>): Promise<void> {
    if (!selection.isActive()) return Promise.resolve()
    actions.reset(selection.getSelectedId() !== contact.id)
    return selection.select(contact)
  }

  function clearSelection(): void {
    if (!selection.isActive()) return
    actions.reset(true)
    selection.clearSelection()
  }

  const date = (value: string | null): string =>
    value ? new Date(value).toLocaleString('ru-RU') : '—'
  const typeName = (value: string): string =>
    contactTypeOptions.find((item) => item.value === value)?.label ?? value

  return {
    contacts: list.contacts,
    selected: selection.selected,
    statuses: dictionaries.statuses,
    statusCounts: list.statusCounts,
    countsError: list.countsError,
    assignees: dictionaries.assignees,
    history: selection.history,
    comments: selection.comments,
    search: list.search,
    type: list.type,
    status: list.status,
    unassigned: list.unassigned,
    assigneeFilter: list.assigneeFilter,
    loading: list.loading,
    detailLoading: selection.detailLoading,
    detailError: selection.detailError,
    saving: actions.saving,
    error: list.error,
    statusLoading: dictionaries.statusLoading,
    statusReady: dictionaries.statusReady,
    statusError: dictionaries.statusError,
    assigneeLoading: dictionaries.assigneeLoading,
    assigneeReady: dictionaries.assigneeReady,
    assigneeError: dictionaries.assigneeError,
    actionError: actions.actionError,
    commentBody: actions.commentBody,
    meta: list.meta,
    canManage,
    canManageStatus: dictionaries.canManageStatus,
    currentStatus: dictionaries.currentStatus,
    allowedStatuses: dictionaries.allowedStatuses,
    transitionReady: dictionaries.transitionReady,
    canAssign: dictionaries.canAssign,
    statusOptions: dictionaries.statusOptions,
    assigneeOptions: dictionaries.assigneeOptions,
    assigneeFilterOptions: dictionaries.assigneeFilterOptions,
    date,
    statusName: dictionaries.statusName,
    typeName,
    load: list.load,
    select,
    clearSelection,
    changeStatus: actions.changeStatus,
    changeAssignee: actions.changeAssignee,
    submitComment: actions.submitComment,
    initialize,
    refreshStatusCounts: list.refreshStatusCounts,
  }
}
