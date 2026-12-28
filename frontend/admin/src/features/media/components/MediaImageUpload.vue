<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { FileImage } from '@lucide/vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiField from '../../../components/ui/UiField.vue'
import UiFileDropzone from '../../../components/ui/UiFileDropzone.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import type { useInlineMediaUpload } from '../composables/useInlineMediaUpload'

const props = defineProps<{
  upload: ReturnType<typeof useInlineMediaUpload>
  label: string
  uploadLabel?: string
  disabled?: boolean
}>()
const emit = defineEmits<{ chosen: []; cancelled: [] }>()
const input = ref<HTMLInputElement | null>(null)
const dropzone = ref<InstanceType<typeof UiFileDropzone> | null>(null)
const controlsDisabled = computed(
  () => props.disabled || props.upload.uploading.value,
)
function chooseFiles(files: FileList | null) {
  if (controlsDisabled.value || !files?.length) return
  const file = files[0]!
  if (
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
    file.size > 10 * 1024 * 1024
  ) {
    props.upload.error.value =
      'Выберите JPEG, PNG или WebP размером не больше 10 МБ.'
    if (input.value) input.value.value = ''
    return
  }
  props.upload.chooseFile(file)
  emit('chosen')
}
async function cancelFile() {
  if (controlsDisabled.value) return
  props.upload.cancel()
  emit('cancelled')
  await nextTick()
  dropzone.value?.$el.focus()
}
</script>

<template>
  <input
    ref="input"
    :key="upload.inputKey.value"
    type="file"
    accept="image/jpeg,image/png,image/webp"
    class="sr-only"
    tabindex="-1"
    :aria-label="`Загрузить файл — ${label}`"
    :disabled="controlsDisabled"
    @change="chooseFiles(($event.target as HTMLInputElement).files)"
  />
  <UiFileDropzone
    ref="dropzone"
    :label="uploadLabel || 'Выберите или перетащите фото в эту область'"
    drop-label="Отпустите фото для добавления"
    description="Формат — JPEG, JPG, PNG, WebP. Размер — не больше 10 МБ."
    format-label="IMG"
    :disabled="controlsDisabled"
    @choose="input?.click()"
    @files="chooseFiles"
  >
    <template #icon><FileImage :size="44" :stroke-width="1.4" /></template>
  </UiFileDropzone>
  <template v-if="upload.file.value">
    <output
      class="block break-words text-xs text-gray-500 [overflow-wrap:anywhere]"
      aria-live="polite"
      >{{ upload.file.value.name }}</output
    >
    <UiField label="Название файла" required
      ><UiInput
        v-model="upload.title.value"
        maxlength="255"
        :disabled="controlsDisabled"
    /></UiField>
    <UiField label="Описание загружаемого изображения" required
      ><UiInput
        v-model="upload.alt.value"
        maxlength="255"
        :disabled="controlsDisabled"
    /></UiField>
    <div class="flex flex-wrap gap-2">
      <UiButton
        type="button"
        size="sm"
        :loading="upload.uploading.value"
        :disabled="disabled"
        @click="upload.upload"
        >Загрузить и выбрать</UiButton
      >
      <UiButton
        type="button"
        variant="surface"
        size="sm"
        :disabled="controlsDisabled"
        @click="cancelFile"
        >Отменить выбор файла</UiButton
      >
    </div>
  </template>
</template>
