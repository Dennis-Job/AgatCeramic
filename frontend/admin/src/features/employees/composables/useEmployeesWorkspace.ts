import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../../../stores/auth'
import {
  deleteEmployee,
  getEmployeeRoles,
  getEmployees,
  saveEmployee,
} from '../services/employees'
import type {
  Employee,
  EmployeeForm,
  EmployeeRole,
} from '../types/employee.types'

const emptyForm = (): EmployeeForm => ({
  name: '',
  email: '',
  password: '',
  password_confirmation: '',
  status: 'active',
  role_ids: [],
})

export function useEmployeesWorkspace() {
  const auth = useAuthStore()
  const router = useRouter()
  const employees = ref<Employee[]>([])
  const roles = ref<EmployeeRole[]>([])
  const search = ref('')
  const status = ref('')
  const loading = ref(true)
  const rolesLoading = ref(false)
  const rolesReady = ref(false)
  const error = ref('')
  const rolesError = ref('')
  const formError = ref('')
  const deleteError = ref('')
  const isFormOpen = ref(false)
  const editing = ref<Employee | null>(null)
  const deleting = ref<Employee | null>(null)
  const saving = ref(false)
  const isDeleting = ref(false)
  const form = ref<EmployeeForm>(emptyForm())
  const title = computed(() =>
    editing.value ? 'Редактировать сотрудника' : 'Новый сотрудник',
  )
  const canManage = computed(() => auth.hasPermission('admin-users.manage'))
  const assignableRoleIds = computed(
    () => new Set(roles.value.map((role) => role.id)),
  )
  const canCreate = computed(
    () => canManage.value && rolesReady.value && roles.value.length > 0,
  )
  const roleCatalogueEmpty = computed(
    () => rolesReady.value && roles.value.length === 0,
  )
  const hasEmployeesWithUnavailableRoles = computed(
    () =>
      rolesReady.value &&
      employees.value.some(
        (employee) => employee.can_update && !hasAssignableRoles(employee),
      ),
  )

  function hasAssignableRoles(employee: Employee): boolean {
    return employee.roles.every((role) => assignableRoleIds.value.has(role.id))
  }

  function canEdit(employee: Employee): boolean {
    return (
      canManage.value &&
      employee.can_update &&
      rolesReady.value &&
      hasAssignableRoles(employee)
    )
  }

  function openForm(employee: Employee | null = null): void {
    if (employee ? !canEdit(employee) : !canCreate.value) return
    editing.value = employee
    formError.value = ''
    form.value = employee
      ? {
          name: employee.name,
          email: employee.email,
          status: employee.status,
          role_ids: employee.roles.map((role) => role.id),
        }
      : emptyForm()
    isFormOpen.value = true
  }

  function closeForm(): void {
    if (!saving.value) isFormOpen.value = false
  }

  async function load(): Promise<void> {
    loading.value = true
    error.value = ''
    try {
      employees.value = (await getEmployees(search.value, status.value)).data
    } catch (reason) {
      error.value =
        reason instanceof Error
          ? reason.message
          : 'Не удалось загрузить сотрудников.'
    } finally {
      loading.value = false
    }
  }

  async function loadRoles(): Promise<void> {
    if (!canManage.value || rolesLoading.value) return
    rolesLoading.value = true
    rolesReady.value = false
    try {
      roles.value = await getEmployeeRoles()
      rolesError.value = ''
      rolesReady.value = true
    } catch (reason) {
      rolesError.value =
        reason instanceof Error ? reason.message : 'Не удалось загрузить роли.'
    } finally {
      rolesLoading.value = false
    }
  }

  async function initialize(): Promise<void> {
    await Promise.all([load(), loadRoles()])
  }

  async function submit(): Promise<void> {
    const employee = editing.value
    if (saving.value || (employee ? !canEdit(employee) : !canCreate.value))
      return
    formError.value = ''

    const { role_ids: roleIds, ...attributes } = form.value
    const rolesChanged =
      !employee ||
      employee.roles.length !== roleIds.length ||
      employee.roles.some((role) => !roleIds.includes(role.id))
    if (rolesChanged && roleIds.length === 0) {
      formError.value = 'Выберите хотя бы одну роль.'
      return
    }
    if (
      rolesChanged &&
      roleIds.some((id) => !assignableRoleIds.value.has(id))
    ) {
      formError.value = 'Выберите роли, доступные для назначения.'
      return
    }

    saving.value = true
    const changedOwnPassword =
      Boolean(attributes.password) && employee?.id === auth.user?.id
    try {
      await saveEmployee(
        employee?.id ?? null,
        rolesChanged ? { ...attributes, role_ids: roleIds } : attributes,
      )
      if (changedOwnPassword) {
        await auth.logout()
        await router.replace({
          name: 'login',
          query: { password_changed: '1' },
        })
        return
      }
      isFormOpen.value = false
      await load()
    } catch (reason) {
      formError.value =
        reason instanceof Error
          ? reason.message
          : 'Не удалось сохранить сотрудника.'
    } finally {
      saving.value = false
    }
  }

  function openDelete(employee: Employee): void {
    if (!canManage.value || !employee.can_delete) return
    deleteError.value = ''
    deleting.value = employee
  }

  async function remove(): Promise<void> {
    const employee = deleting.value
    if (!canManage.value || !employee?.can_delete || isDeleting.value) return
    isDeleting.value = true
    deleteError.value = ''
    try {
      await deleteEmployee(employee.id)
      deleting.value = null
      await load()
    } catch (reason) {
      deleteError.value =
        reason instanceof Error
          ? reason.message
          : 'Не удалось удалить сотрудника.'
    } finally {
      isDeleting.value = false
    }
  }

  function cancelDelete(): void {
    if (isDeleting.value) return
    deleting.value = null
    deleteError.value = ''
  }

  return {
    employees,
    roles,
    search,
    status,
    loading,
    rolesLoading,
    roleCatalogueEmpty,
    error,
    rolesError,
    formError,
    deleteError,
    isFormOpen,
    editing,
    deleting,
    saving,
    isDeleting,
    form,
    title,
    canManage,
    canCreate,
    canEdit,
    hasEmployeesWithUnavailableRoles,
    openForm,
    closeForm,
    load,
    loadRoles,
    initialize,
    submit,
    openDelete,
    remove,
    cancelDelete,
  }
}
