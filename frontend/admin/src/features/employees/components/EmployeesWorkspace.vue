<script setup lang="ts">
import { nextTick, onMounted, useTemplateRef } from 'vue'
import { Plus } from '@lucide/vue'
import ConfirmDialog from '../../../components/shared/ConfirmDialog.vue'
import AdminWorkspace from '../../../components/shared/AdminWorkspace.vue'
import PageHeader from '../../../components/shared/PageHeader.vue'
import UiAlert from '../../../components/ui/UiAlert.vue'
import UiNotification from '../../../components/ui/UiNotification.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiSelect from '../../../components/ui/UiSelect.vue'
import { useEmployeesWorkspace } from '../composables/useEmployeesWorkspace'
import EmployeeFormDialog from './EmployeeFormDialog.vue'
import EmployeesList from './EmployeesList.vue'

const workspace = useEmployeesWorkspace()
const employeeSearch = useTemplateRef<HTMLFormElement>('employeeSearch')
const statusFilterOptions = [
  { label: 'Все статусы', value: '' },
  { label: 'Активные', value: 'active' },
  { label: 'Заблокированные', value: 'blocked' },
]
onMounted(workspace.initialize)

async function retryRoles(event: MouseEvent): Promise<void> {
  const trigger = event.currentTarget
  const restoreFocus = document.activeElement === trigger
  await workspace.loadRoles()
  await nextTick()

  if (!restoreFocus || !(trigger instanceof HTMLButtonElement)) return
  const focused = document.activeElement
  if (focused !== trigger && focused !== document.body) return
  const target = trigger.isConnected
    ? trigger
    : employeeSearch.value?.querySelector('input')
  target?.focus({ preventScroll: true })
}
</script>

<template>
  <AdminWorkspace mode="list">
    <template #intro>
      <PageHeader eyebrow="Управление" title="Команда и доступ"
        ><template #actions
          ><UiButton
            v-if="workspace.canManage.value"
            :disabled="!workspace.canCreate.value"
            @click="workspace.openForm()"
            ><Plus :size="18" aria-hidden="true" />Добавить сотрудника</UiButton
          ></template
        ></PageHeader
      >
      <slot name="navigation" />
    </template>

    <UiNotification v-if="workspace.error.value">{{
      workspace.error.value
    }}</UiNotification>
    <div class="min-w-0">
      <div
        v-if="
          !workspace.error.value &&
          (workspace.rolesError.value ||
            workspace.roleCatalogueEmpty.value ||
            workspace.hasEmployeesWithUnavailableRoles.value)
        "
        class="admin-container"
      >
        <UiAlert tone="primary" live="polite">
          <template v-if="workspace.rolesError.value">
            <template v-if="workspace.rolesLoading.value">
              Загрузка ролей…
            </template>
            <template v-else>
              {{ workspace.rolesError.value }} Редактирование сотрудников
              временно недоступно.
            </template>
          </template>
          <template v-else-if="workspace.roleCatalogueEmpty.value">
            Нет ролей, доступных для назначения. Добавить сотрудника пока
            нельзя.
          </template>
          <template v-else>
            Некоторые назначенные роли отсутствуют в списке доступных. Обновите
            страницу, чтобы проверить доступ к этим сотрудникам.
          </template>
        </UiAlert>
        <UiButton
          v-if="workspace.rolesError.value"
          class="mt-2"
          size="sm"
          variant="secondary"
          :loading="workspace.rolesLoading.value"
          @click="retryRoles"
          >Повторить загрузку ролей</UiButton
        >
      </div>
      <form
        ref="employeeSearch"
        role="search"
        class="admin-container grid grid-cols-2 gap-3 border-b border-gray-100 py-4 admin-employees-filter-grid"
        @submit.prevent="workspace.load()"
      >
        <UiInput
          v-model="workspace.search.value"
          class="col-span-2 sm:col-auto"
          searchable
          placeholder="Имя или email"
          aria-label="Поиск сотрудников"
        />
        <UiSelect
          v-model="workspace.status.value"
          accessible-name="Фильтр по статусу"
          :options="statusFilterOptions"
          @change="workspace.load()"
        />
        <UiButton type="submit" variant="secondary" class="w-full sm:w-auto"
          >Найти</UiButton
        >
      </form>
      <EmployeesList
        v-if="!workspace.error.value"
        :employees="workspace.employees.value"
        :loading="workspace.loading.value"
        :can-manage="workspace.canManage.value"
        :can-edit="workspace.canEdit"
        @edit="workspace.openForm"
        @remove="workspace.openDelete"
      />
    </div>
    <EmployeeFormDialog
      v-model:form="workspace.form.value"
      :open="workspace.isFormOpen.value"
      :title="workspace.title.value"
      :editing="workspace.editing.value"
      :roles="workspace.roles.value"
      :busy="workspace.saving.value"
      :error="workspace.formError.value"
      @close="workspace.closeForm"
      @submit="workspace.submit"
    />
    <ConfirmDialog
      :open="Boolean(workspace.deleting.value)"
      title="Удалить сотрудника?"
      :description="`Учётная запись «${workspace.deleting.value?.name ?? ''}» будет удалена. Это действие нельзя отменить.`"
      :busy="workspace.isDeleting.value"
      :error="workspace.deleteError.value"
      @close="workspace.cancelDelete"
      @confirm="workspace.remove"
    />
  </AdminWorkspace>
</template>
