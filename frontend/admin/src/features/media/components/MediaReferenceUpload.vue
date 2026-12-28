<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { FileText } from '@lucide/vue'
import UiFileDropzone from '../../../components/ui/UiFileDropzone.vue'
import type { useInlineMediaUpload } from '../composables/useInlineMediaUpload'
import type { Media } from '../types/media.types'
import MediaUploadFields from './MediaUploadFields.vue'

const props = defineProps<{
  upload: ReturnType<typeof useInlineMediaUpload>
  kind: Media['kind']
  label: string
  disabled?: boolean
}>()
const documentInput = ref<HTMLInputElement | null>(null)
const documentDropzone = ref<InstanceType<typeof UiFileDropzone> | null>(null)
const controlsDisabled = computed(
  () => props.disabled || props.upload.uploading.value,
)
function chooseDocumentFiles(files: FileList | null) {
  if (controlsDisabled.value || !files?.length) return
  props.upload.chooseFile(files[0]!)
}
async function cancelFile() {
  if (controlsDisabled.value) return
  props.upload.cancel()
  if (props.kind === 'document') {
    await nextTick()
    documentDropzone.value?.$el.focus()
  }
}
</script>

<template>
  <template v-if="kind === 'document'">
    <input
      ref="documentInput"
      :key="upload.inputKey.value"
      type="file"
      accept="application/pdf"
      :aria-label="`Загрузить файл — ${label}`"
      :disabled="controlsDisabled"
      class="hidden"
      tabindex="-1"
      @change="chooseDocumentFiles(($event.target as HTMLInputElement).files)"
    />
    <UiFileDropzone
      ref="documentDropzone"
      label="Перетащите PDF или нажмите для добавления"
      drop-label="Отпустите PDF для добавления"
      description="Формат — PDF. Размер — не больше 20 МБ."
      format-label="PDF"
      icon-tone="red"
      :disabled="controlsDisabled"
      @choose="documentInput?.click()"
      @files="chooseDocumentFiles"
      ><template #icon><FileText :size="44" :stroke-width="1.4" /></template
    ></UiFileDropzone>
    <output
      v-if="upload.file.value"
      class="block break-words text-xs text-gray-500 [overflow-wrap:anywhere]"
      aria-live="polite"
      >{{ upload.file.value.name }}</output
    >
  </template>
  <label v-else class="block text-sm font-medium text-gray-500"
    >Загрузить файл — {{ label }}
    <input
      :key="upload.inputKey.value"
      type="file"
      accept="image/jpeg,image/png,image/webp"
      :disabled="controlsDisabled"
      class="mt-2 block w-full min-w-0 text-sm"
      @change="upload.choose"
    />
  </label>
  <MediaUploadFields
    :upload="upload"
    :kind="kind"
    :disabled="disabled"
    :button-variant="kind === 'document' ? 'primary' : 'secondary'"
    @cancel="cancelFile"
  />
</template>
