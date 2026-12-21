<script setup lang="ts">
import UiNotification from '../../../components/ui/UiNotification.vue'
import { X } from '@lucide/vue'
import { ref, useId } from 'vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiDialogFooter from '../../../components/ui/UiDialogFooter.vue'
import UiCheckbox from '../../../components/ui/UiCheckbox.vue'
import UiDialog from '../../../components/ui/UiDialog.vue'
import UiField from '../../../components/ui/UiField.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiTextarea from '../../../components/ui/UiTextarea.vue'
import MediaImageEditor from '../../media/components/MediaImageEditor.vue'
import { storeMapProviders, type StoreForm } from '../types/store.types'

defineProps<{
  open: boolean
  editing: boolean
  busy: boolean
  photoPending: boolean
  photoUploading: boolean
  error: string
  form: StoreForm
}>()
const emit = defineEmits<{
  close: []
  submit: []
  photoPending: [value: boolean]
  photoUploading: [value: boolean]
}>()
const imagePreviewOpen = ref(false)
const mapsHelpId = useId()
</script>

<template>
  <UiDialog
    :open="open"
    labelledby="store-dialog-title"
    :close-disabled="busy || photoUploading"
    :suspended="imagePreviewOpen"
    panel-class="w-full max-w-3xl"
    @close="emit('close')"
  >
    <form
      class="flex max-h-[90dvh] w-full flex-col overflow-hidden"
      @submit.prevent="emit('submit')"
    >
      <div class="flex shrink-0 items-start justify-between gap-3">
        <h2 id="store-dialog-title" class="text-lg font-bold">
          {{ editing ? 'Редактировать магазин' : 'Новый магазин' }}
        </h2>
        <UiButton
          type="button"
          variant="surface"
          size="sm"
          aria-label="Закрыть окно магазина"
          :disabled="busy || photoUploading"
          @click="emit('close')"
          ><X :size="20" aria-hidden="true"
        /></UiButton>
      </div>
      <div
        class="-m-[var(--admin-focus-halo-width)] min-h-0 overflow-y-auto overscroll-contain p-[var(--admin-focus-halo-width)]"
      >
        <UiNotification v-if="error">{{ error }}</UiNotification>
        <div class="mt-6 grid min-w-0 gap-4">
          <div class="grid min-w-0 gap-4 sm:grid-cols-2">
            <UiField label="Название" required>
              <UiInput
                v-model="form.name"
                required
                maxlength="255"
                :disabled="busy"
                data-autofocus
              />
            </UiField>
            <UiField label="Адрес" required>
              <UiInput
                v-model="form.address"
                required
                maxlength="255"
                :disabled="busy"
              />
            </UiField>
            <UiField label="Телефон">
              <UiInput
                :model-value="form.phone ?? ''"
                type="tel"
                maxlength="50"
                :disabled="busy"
                @update:model-value="form.phone = $event || null"
              />
            </UiField>
          </div>
          <MediaImageEditor
            v-if="open"
            v-model="form.image_media_id"
            compact
            label="Фото магазина"
            empty-selection-label="Без фото"
            preview-label="Увеличить фото магазина"
            remove-label="Убрать фото магазина"
            :disabled="busy"
            @pending="emit('photoPending', $event)"
            @uploading="emit('photoUploading', $event)"
            @preview-open="imagePreviewOpen = $event"
          />
          <fieldset class="grid min-w-0 gap-3">
            <legend class="mb-2 text-sm font-semibold">Карты</legend>
            <p :id="mapsHelpId" class="text-sm text-gray-500">
              Вставьте код виджета или ссылку для встраивания, которую выдаёт
              сервис карт.
            </p>
            <UiField
              v-for="(label, provider) in storeMapProviders"
              :key="provider"
              :label="label"
            >
              <UiTextarea
                v-model="form.map_embeds[provider]"
                compact
                rows="2"
                maxlength="20000"
                :aria-describedby="mapsHelpId"
                :disabled="busy"
              />
            </UiField>
          </fieldset>
          <UiCheckbox
            mode="boolean"
            :checked="form.is_published"
            :disabled="busy"
            @update:checked="form.is_published = $event"
            >Опубликовать магазин</UiCheckbox
          >
        </div>
      </div>
      <UiDialogFooter class="store-form-dialog-footer">
        <template #note
          >Часы работы можно настроить после сохранения магазина.</template
        >
        <div class="flex shrink-0 items-center gap-3">
          <UiButton
            type="button"
            variant="secondary"
            :disabled="busy || photoUploading"
            @click="emit('close')"
            >Отмена</UiButton
          >
          <UiButton :loading="busy" :disabled="photoPending || photoUploading">
            Сохранить
          </UiButton>
        </div>
      </UiDialogFooter>
    </form>
  </UiDialog>
</template>

<style scoped>
.store-form-dialog-footer {
  position: static;
}
</style>
