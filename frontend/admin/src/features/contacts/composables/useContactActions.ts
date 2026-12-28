import { ref, type Ref } from 'vue'
import { notifyAdminNotificationsChanged } from '../../notifications/services/notificationChanges'
import {
  addContactComment,
  assignContact,
  updateContactStatus,
} from '../services/contacts'
import type { useContactDictionaries } from './useContactDictionaries'
import type { useContactSelection } from './useContactSelection'

type ContactActionsContext = {
  canManage: Ref<boolean>
  dictionaries: ReturnType<typeof useContactDictionaries>
  selection: ReturnType<typeof useContactSelection>
  reloadList: () => Promise<unknown>
  refreshStatusCounts: () => Promise<void>
}

export function useContactActions({
  canManage,
  dictionaries,
  selection,
  reloadList,
  refreshStatusCounts,
}: ContactActionsContext) {
  const saving = ref(false)
  const actionError = ref('')
  const commentBody = ref('')

  function reset(clearDraft = false): void {
    saving.value = false
    actionError.value = ''
    if (clearDraft) commentBody.value = ''
  }

  async function run(
    command: (id: number, request: number) => Promise<void>,
    fallbackError: string,
  ): Promise<void> {
    if (
      saving.value ||
      selection.detailLoading.value ||
      !selection.selected.value ||
      !canManage.value ||
      !selection.isActive()
    )
      return
    const { id } = selection.selected.value
    const request = selection.getRequest()
    saving.value = true
    actionError.value = ''
    try {
      await command(id, request)
    } catch (reason) {
      if (selection.isCurrent(request))
        actionError.value =
          reason instanceof Error ? reason.message : fallbackError
    } finally {
      if (selection.isCurrent(request)) saving.value = false
    }
  }

  async function refreshAfterSave(id: number, request: number): Promise<void> {
    await Promise.all([selection.refresh(id, request), reloadList()])
  }

  async function changeStatus(targetStatus: string): Promise<void> {
    if (
      !dictionaries.canManageStatus.value ||
      !dictionaries.transitionReady.value ||
      !dictionaries.allowedStatuses.value.some(
        (item) => item.code === targetStatus,
      )
    )
      return
    await run(async (id, request) => {
      await updateContactStatus(id, targetStatus)
      if (!selection.isActive()) return
      notifyAdminNotificationsChanged()
      await Promise.all([refreshStatusCounts(), refreshAfterSave(id, request)])
    }, 'Не удалось изменить статус.')
  }

  async function changeAssignee(value: string): Promise<void> {
    if (!dictionaries.canAssign.value) return
    await run(async (id, request) => {
      await assignContact(id, value ? Number(value) : null)
      if (selection.isActive()) await refreshAfterSave(id, request)
    }, 'Не удалось назначить ответственного.')
  }

  async function submitComment(): Promise<void> {
    if (!commentBody.value.trim()) return
    const body = commentBody.value
    await run(async (id, request) => {
      const comment = await addContactComment(id, body)
      if (!selection.isCurrent(request)) return
      if (commentBody.value === body) commentBody.value = ''
      await selection.showComment(id, comment)
    }, 'Не удалось добавить комментарий.')
  }

  return {
    saving,
    actionError,
    commentBody,
    reset,
    changeStatus,
    changeAssignee,
    submitComment,
  }
}
