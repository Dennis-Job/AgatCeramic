<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { Clock3, Pencil, Plus, Trash2 } from '@lucide/vue'
import AdminEditorLayout from '../../../components/shared/AdminEditorLayout.vue'
import ConfirmDialog from '../../../components/shared/ConfirmDialog.vue'
import UiNotification from '../../../components/ui/UiNotification.vue'
import UiBadge from '../../../components/ui/UiBadge.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiEmptyState from '../../../components/ui/UiEmptyState.vue'
import UiLoadingState from '../../../components/ui/UiLoadingState.vue'
import UiPagination from '../../../components/ui/UiPagination.vue'
import { useStores } from '../composables/useStores'
import type { Store } from '../types/store.types'
import StoreFormDialog from './StoreFormDialog.vue'
import WorkingHoursDialog from './WorkingHoursDialog.vue'
import { formatPhone } from '../../../utils/phone'

const stores = useStores()
const deleting = ref<Store | null>(null)

async function removeSelected(): Promise<void> {
  if (deleting.value && (await stores.remove(deleting.value)))
    deleting.value = null
}

function confirmDelete(store: Store): void {
  stores.deleteError.value = ''
  deleting.value = store
}

onMounted(() => stores.load())
onBeforeRouteLeave(stores.confirmDiscard)
onBeforeRouteUpdate((to, from) =>
  to.query.section === from.query.section ? true : stores.confirmDiscard(),
)
function beforeUnload(event: BeforeUnloadEvent): void {
  if (!stores.dirty.value && !stores.busy.value) return
  event.preventDefault()
  event.returnValue = ''
}
onMounted(() => window.addEventListener('beforeunload', beforeUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))
</script>

<template>
  <section class="min-w-0">
    <AdminEditorLayout>
      <template #toolbar-navigation>
        <slot name="toolbar-navigation" />
      </template>
      <template #toolbar>
        <h1 class="text-xl font-semibold">Магазины</h1>
        <UiButton @click="stores.openEditor()">
          <Plus :size="17" aria-hidden="true" />Добавить магазин
        </UiButton>
      </template>
      <template #default>
        <div class="admin-container">
          <UiNotification v-if="stores.error.value">{{
            stores.error.value
          }}</UiNotification>
          <UiButton
            v-if="stores.error.value"
            class="mb-4"
            variant="secondary"
            @click="stores.load()"
            >Повторить загрузку</UiButton
          >
          <UiNotification v-if="stores.success.value" tone="success">{{
            stores.success.value
          }}</UiNotification>
          <section
            v-if="!stores.error.value || stores.loading.value"
            aria-labelledby="stores-list-title"
          >
            <h2
              id="stores-list-title"
              class="px-3 py-3 font-semibold text-gray-500"
            >
              Список магазинов
            </h2>
            <UiLoadingState
              v-if="stores.loading.value"
              label="Загрузка магазинов…"
            />
            <div
              v-else-if="stores.items.value.length"
              class="divide-y divide-gray-200 border-y border-gray-200"
            >
              <article
                v-for="store in stores.items.value"
                :key="store.id"
                class="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:gap-3"
              >
                <div class="min-w-0 sm:flex-1">
                  <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h3 class="min-w-0 break-words text-sm font-semibold">
                      {{ store.name }}
                    </h3>
                    <UiBadge :tone="store.is_published ? 'success' : 'neutral'">
                      {{ store.is_published ? 'Опубликован' : 'Черновик' }}
                    </UiBadge>
                  </div>
                  <p class="break-words text-sm text-gray-500">
                    {{ store.address }}
                  </p>
                  <p v-if="store.phone" class="text-sm text-gray-500">
                    {{ formatPhone(store.phone) }}
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-1">
                  <UiButton
                    variant="secondary"
                    size="sm"
                    :aria-label="`Часы работы магазина ${store.name}`"
                    @click="stores.openHours(store)"
                  >
                    <Clock3 :size="17" aria-hidden="true" />Часы работы
                  </UiButton>
                  <UiButton
                    variant="primary-ghost"
                    size="sm"
                    :aria-label="`Редактировать магазин ${store.name}`"
                    @click="stores.openEditor(store)"
                  >
                    <Pencil :size="17" aria-hidden="true" />
                  </UiButton>
                  <UiButton
                    variant="danger-ghost"
                    size="sm"
                    :aria-label="`Удалить магазин ${store.name}`"
                    @click="confirmDelete(store)"
                  >
                    <Trash2 :size="17" aria-hidden="true" />
                  </UiButton>
                </div>
              </article>
            </div>
            <UiEmptyState v-else label="Магазинов пока нет." />
          </section>
          <UiPagination
            v-if="stores.pagination.value"
            :meta="stores.pagination.value"
            :loading="stores.loading.value"
            @change="stores.load"
          />
        </div>
      </template>
    </AdminEditorLayout>
    <StoreFormDialog
      :open="stores.editorOpen.value"
      :editing="Boolean(stores.editing.value)"
      :busy="stores.busy.value"
      :photo-pending="stores.photoPending.value"
      :photo-uploading="stores.photoUploading.value"
      :error="stores.formError.value"
      :form="stores.form.value"
      @close="stores.closeEditor"
      @submit="stores.submit"
      @photo-pending="stores.photoPending.value = $event"
      @photo-uploading="stores.photoUploading.value = $event"
    />
    <WorkingHoursDialog
      :open="Boolean(stores.hoursStore.value)"
      :store-name="stores.hoursStore.value?.name ?? ''"
      :busy="stores.busy.value"
      :error="stores.hoursError.value"
      :hours="stores.hours.value"
      @close="stores.closeHours"
      @submit="stores.submitHours"
    />
    <ConfirmDialog
      :open="Boolean(deleting)"
      title="Удалить магазин?"
      :description="`Магазин «${deleting?.name ?? ''}» и его часы работы будут удалены.`"
      :busy="stores.busy.value"
      :error="stores.deleteError.value"
      @close="deleting = null"
      @confirm="removeSelected"
    />
  </section>
</template>
