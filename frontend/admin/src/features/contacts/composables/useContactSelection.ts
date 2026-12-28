import { getCurrentScope, onScopeDispose, ref } from 'vue'
import { useRecordActivity } from '../../../composables/useRecordActivity'
import {
  getContact,
  getContactHistory,
  getContactComments,
} from '../services/contacts'
import type { Contact } from '../types/contact.types'

export function useContactSelection() {
  const selected = ref<Contact | null>(null)
  const detailLoading = ref(false)
  const detailError = ref('')
  const activity = useRecordActivity(
    () => selected.value?.id,
    getContactHistory,
    getContactComments,
  )
  let selectedId: number | null = null
  let detailRequest = 0
  let disposed = false
  if (getCurrentScope())
    onScopeDispose(() => {
      disposed = true
      detailRequest++
    })
  const isCurrent = (request: number) => !disposed && request === detailRequest

  async function refresh(id: number, request: number): Promise<void> {
    if (!isCurrent(request)) return
    detailLoading.value = true
    detailError.value = ''
    try {
      const contact = await getContact(id)
      if (!isCurrent(request)) return
      const snapshot = await activity.fetchSnapshot(id)
      if (!isCurrent(request)) return
      activity.replaceSnapshot(snapshot)
      selected.value = contact
    } catch (reason) {
      if (!isCurrent(request)) return
      detailError.value =
        reason instanceof Error
          ? reason.message
          : 'Не удалось загрузить детали обращения.'
    } finally {
      if (isCurrent(request)) detailLoading.value = false
    }
  }

  async function select(contact: Pick<Contact, 'id'>): Promise<void> {
    if (disposed) return
    if (selectedId !== contact.id) clearSelection()
    selectedId = contact.id
    await refresh(contact.id, ++detailRequest)
  }

  function clearSelection(): void {
    detailRequest++
    selectedId = null
    selected.value = null
    activity.replaceSnapshot()
    detailLoading.value = false
    detailError.value = ''
  }

  return {
    selected,
    detailLoading,
    detailError,
    history: activity.history,
    comments: activity.comments,
    showComment: activity.showComment,
    select,
    clearSelection,
    refresh,
    getSelectedId: () => selectedId,
    getRequest: () => detailRequest,
    isCurrent,
    isActive: () => !disposed,
  }
}
