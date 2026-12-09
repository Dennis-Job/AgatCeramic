import { computed, ref, type Ref } from 'vue'
import { notifyAdminNotificationsChanged } from '../../notifications/services/notificationChanges'
import {
  addOrderComment,
  assignOrder,
  updateOrderStatus,
} from '../services/orders'
import type { Order } from '../types/order.types'
import type { useOrderDetails } from './useOrderDetails'
import { useOrderPayment } from './useOrderPayment'

type OrderCommandPermissions = {
  canManage: Readonly<Ref<boolean>>
  canManageStatus: Readonly<Ref<boolean>>
  canManagePayment: Readonly<Ref<boolean>>
  canAssign: Readonly<Ref<boolean>>
}

export function useOrderCommands(
  details: ReturnType<typeof useOrderDetails>,
  reloadList: () => Promise<unknown>,
  permissions: OrderCommandPermissions,
) {
  const payment = useOrderPayment(details.selected)
  const statusDraft = ref('')
  const commentBody = ref('')
  const saving = ref(false)
  const actionError = ref('')
  let savedStatus: string | undefined
  const hasUnsavedChanges = computed(
    () =>
      Boolean(commentBody.value.trim()) ||
      Boolean(
        details.selected.value &&
        statusDraft.value !== details.selected.value.status,
      ) ||
      payment.dirty.value,
  )

  function resetAction(): void {
    actionError.value = ''
    saving.value = false
  }

  function resetDrafts(): void {
    savedStatus = undefined
    commentBody.value = ''
    statusDraft.value = ''
    payment.reset()
    resetAction()
  }

  function syncDrafts(order: Order, previousOrder: Order | null): void {
    if (
      !previousOrder ||
      statusDraft.value === (savedStatus ?? previousOrder.status)
    )
      statusDraft.value = order.status
    payment.syncDraft(order, previousOrder)
    savedStatus = undefined
  }

  function editableOrder(): Order | null {
    return saving.value || details.detailLoading.value
      ? null
      : details.selected.value
  }

  async function runCommand(
    command: (isCurrent: () => boolean) => Promise<void>,
    fallbackError: string,
  ): Promise<void> {
    const isCurrent = details.captureRequest()
    saving.value = true
    actionError.value = ''
    try {
      await command(isCurrent)
    } catch (reason) {
      if (isCurrent())
        actionError.value =
          reason instanceof Error ? reason.message : fallbackError
    } finally {
      if (isCurrent()) saving.value = false
    }
  }

  async function refreshOrder(
    id: number,
    isCurrent: () => boolean,
  ): Promise<void> {
    await Promise.all([
      isCurrent() && details.load(id, isCurrent, syncDrafts),
      reloadList(),
    ])
  }

  async function changeStatus(): Promise<void> {
    const order = editableOrder()
    if (!order || !permissions.canManageStatus.value) return
    const { id } = order
    const status = statusDraft.value
    await runCommand(async (isCurrent) => {
      await updateOrderStatus(id, status)
      notifyAdminNotificationsChanged()
      if (isCurrent()) savedStatus = status
      await refreshOrder(id, isCurrent)
    }, 'Не удалось изменить статус.')
  }

  async function savePayment(): Promise<void> {
    const order = editableOrder()
    if (!order || !permissions.canManagePayment.value) return
    const submission = payment.prepareSubmission(order)
    if (typeof submission === 'string') {
      actionError.value = submission
      return
    }
    await runCommand(async (isCurrent) => {
      await payment.save(order.id, submission, isCurrent)
      await refreshOrder(order.id, isCurrent)
    }, 'Не удалось сохранить оплату.')
  }

  async function submitComment(): Promise<void> {
    const order = editableOrder()
    if (!order || !permissions.canManage.value || !commentBody.value.trim())
      return
    const { id } = order
    const body = commentBody.value
    await runCommand(async (isCurrent) => {
      const comment = await addOrderComment(id, body)
      if (!isCurrent()) return
      if (commentBody.value === body) commentBody.value = ''
      await details.activity.showComment(id, comment)
    }, 'Не удалось добавить комментарий.')
  }

  async function changeAssignee(value: string): Promise<void> {
    const order = editableOrder()
    if (!order || !permissions.canAssign.value) return
    const assigneeId = value ? Number(value) : null
    if (
      assigneeId !== null &&
      (!Number.isSafeInteger(assigneeId) || assigneeId <= 0)
    )
      return
    if ((order.assignee?.id ?? null) === assigneeId) return
    const { id } = order
    await runCommand(async (isCurrent) => {
      await assignOrder(id, assigneeId)
      await Promise.all([
        isCurrent() && details.refreshAssignee(id, isCurrent),
        reloadList(),
      ])
    }, 'Не удалось обновить ответственного.')
  }

  return {
    saving,
    actionError,
    statusDraft,
    commentBody,
    hasUnsavedChanges,
    paymentForm: payment.paymentForm,
    paymentRequiresDate: payment.paymentRequiresDate,
    resetAction,
    resetDrafts,
    syncDrafts,
    changeStatus,
    changePaymentStatus: payment.changePaymentStatus,
    savePayment,
    submitComment,
    changeAssignee,
  }
}
