import { computed, getCurrentScope, onScopeDispose, ref, type Ref } from 'vue'
import { getContactAssignees, getContactStatuses } from '../services/contacts'
import type {
  Contact,
  ContactAssignee,
  ContactStatus,
} from '../types/contact.types'

export function useContactDictionaries(
  canManage: Ref<boolean>,
  selected: Ref<Contact | null>,
) {
  const statuses = ref<ContactStatus[]>([])
  const assignees = ref<ContactAssignee[]>([])
  const statusLoading = ref(false)
  const statusReady = ref(false)
  const statusError = ref('')
  const assigneeLoading = ref(false)
  const assigneeReady = ref(false)
  const assigneeError = ref('')
  let disposed = false
  if (getCurrentScope()) onScopeDispose(() => (disposed = true))

  const currentStatus = computed(() =>
    statuses.value.find((item) => item.code === selected.value?.status),
  )
  const allowedStatuses = computed(() =>
    (currentStatus.value?.allowed_transitions ?? [])
      .map((code) => statuses.value.find((item) => item.code === code))
      .filter((item): item is ContactStatus => !!item),
  )
  const transitionReady = computed(
    () =>
      !!currentStatus.value &&
      Array.isArray(currentStatus.value.allowed_transitions) &&
      statusReady.value &&
      !statusLoading.value &&
      !statusError.value,
  )
  const canManageStatus = computed(
    () =>
      canManage.value &&
      statusReady.value &&
      !statusLoading.value &&
      !statusError.value,
  )
  const canAssign = computed(
    () =>
      canManage.value &&
      assigneeReady.value &&
      !assigneeLoading.value &&
      !assigneeError.value,
  )
  const statusOptions = computed(() => [
    { label: 'Все статусы', value: '' },
    ...statuses.value.map((item) => ({ label: item.name, value: item.code })),
  ])
  const assigneeOptions = computed(() => [
    { label: 'Не назначен', value: '' },
    ...assignees.value.map((item) => ({
      label: item.name,
      value: String(item.id),
    })),
  ])
  const assigneeFilterOptions = computed(() => [
    { value: '', label: 'Все сотрудники' },
    { value: 'unassigned', label: 'Не назначен' },
    ...assigneeOptions.value.filter((item) => item.value),
  ])
  const statusName = (code: string): string =>
    statuses.value.find((item) => item.code === code)?.name ?? code

  async function loadStatuses(): Promise<void> {
    statusError.value = ''
    statusReady.value = false
    statusLoading.value = true
    try {
      const result = await getContactStatuses()
      if (!disposed) {
        statuses.value = result
        statusReady.value = true
      }
    } catch (reason) {
      if (!disposed)
        statusError.value =
          reason instanceof Error
            ? reason.message
            : 'Не удалось загрузить статусы.'
    } finally {
      if (!disposed) statusLoading.value = false
    }
  }

  async function loadAssignees(): Promise<void> {
    assigneeLoading.value = true
    try {
      const result = await getContactAssignees()
      if (!disposed) {
        assignees.value = result
        assigneeReady.value = true
      }
    } catch (reason) {
      if (!disposed)
        assigneeError.value =
          reason instanceof Error
            ? reason.message
            : 'Не удалось загрузить список ответственных.'
    } finally {
      if (!disposed) assigneeLoading.value = false
    }
  }

  async function initialize(): Promise<void> {
    if (disposed) return
    assigneeError.value = ''
    assigneeReady.value = false
    await loadStatuses()
    if (!disposed && canManage.value) await loadAssignees()
  }

  return {
    statuses,
    assignees,
    statusLoading,
    statusReady,
    statusError,
    assigneeLoading,
    assigneeReady,
    assigneeError,
    currentStatus,
    allowedStatuses,
    transitionReady,
    canManageStatus,
    canAssign,
    statusOptions,
    assigneeOptions,
    assigneeFilterOptions,
    statusName,
    initialize,
  }
}
