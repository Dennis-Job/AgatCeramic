<script setup lang="ts">
import UiNotification from '../../../components/ui/UiNotification.vue'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiImagePreview from '../../../components/ui/UiImagePreview.vue'
import { useAuthStore } from '../../../stores/auth'
import { useInlineMediaUpload } from '../composables/useInlineMediaUpload'
import { useMediaOptions } from '../composables/useMediaOptions'
import type { Media } from '../types/media.types'
import MediaImagePreview from './MediaImagePreview.vue'
import MediaOptionsSelect from './MediaOptionsSelect.vue'
import MediaDocumentLibrary from './MediaDocumentLibrary.vue'
import MediaReferenceUpload from './MediaReferenceUpload.vue'

const props = defineProps<{
  kind: Media['kind']
  label: string
  modelValue: number | null | number[]
  initialFiles?: Media[]
  disabled?: boolean
  inlineUpload?: boolean
  uploadSuccessMessage?: string
  requireManagePermission?: boolean
  loadOptions?: () => Promise<Media[]>
  fallbackImageUrl?: string | null
  hideLabel?: boolean
  emptyImageLabel?: string
}>()
const emit = defineEmits<{
  'update:modelValue': [value: number | null | number[]]
  pending: [value: boolean]
  uploading: [value: boolean]
}>()
const auth = useAuthStore()
const documentQuery = ref('')
const canManage = computed(() => auth.hasPermission('media.manage'))
const canPreview = computed(
  () =>
    auth.hasPermission('content.manage') ||
    auth.hasPermission('catalog.manage'),
)
const canSelect = computed(
  () =>
    Boolean(props.loadOptions) ||
    canManage.value ||
    (!props.requireManagePermission && canPreview.value),
)
const mediaOptions = useMediaOptions(props.kind, {
  canBrowse: canSelect,
  canReadSelection: () => canManage.value || canPreview.value,
  selection: () => props.modelValue,
  initialFiles: () => props.initialFiles,
  eager: props.kind === 'document',
  loadOptions: props.loadOptions,
})
const {
  options,
  loading,
  error,
  selectedFiles,
  selectionLoading,
  selectionError,
  remember,
  retry,
  loadSelection,
} = mediaOptions
const upload = useInlineMediaUpload(
  props.kind,
  (media) => {
    remember(media)
    emit(
      'update:modelValue',
      props.kind === 'document' ? [...selected.value, media.id] : media.id,
    )
  },
  props.uploadSuccessMessage,
)
watch(
  () => upload.uploading.value || Boolean(upload.file.value),
  (value) => emit('pending', value),
)
const preview = computed(() => selectedFiles.value[0])
const previewUrl = computed(
  () =>
    preview.value?.thumbnail_url ||
    preview.value?.url ||
    props.fallbackImageUrl ||
    null,
)
watch(upload.uploading, (value) => emit('uploading', value))
onBeforeUnmount(() => {
  emit('pending', false)
  emit('uploading', false)
})
const selected = computed(() =>
  Array.isArray(props.modelValue) ? props.modelValue : [],
)
</script>

<template>
  <div class="min-w-0">
    <p v-if="!hideLabel" class="text-sm font-medium text-gray-500">
      {{ label }}
    </p>
    <template v-if="!canSelect">
      <p class="mt-1 text-sm text-gray-500" role="status">
        {{ modelValue ? `Выбран файл #${modelValue}.` : 'Файл не выбран.' }}
        Выбор и загрузка доступны сотруднику с правом управления медиа.
      </p>
      <UiImagePreview
        v-if="kind === 'image' && modelValue && !selectionLoading"
        :url="preview?.thumbnail_url || preview?.url || null"
        :alt="preview?.alt || label"
        class="mt-2 max-w-sm"
      />
    </template>
    <p
      v-else-if="loadOptions && loading"
      class="mt-1 text-sm text-gray-500"
      role="status"
    >
      Загрузка файлов…
    </p>
    <div v-else-if="loadOptions && error" class="mt-1">
      <UiNotification>{{ error }}</UiNotification>
      <UiButton
        type="button"
        variant="secondary"
        size="sm"
        class="mt-2"
        :disabled="disabled || upload.uploading.value"
        @click="retry"
        >Повторить загрузку</UiButton
      >
    </div>
    <template v-else-if="kind === 'image'">
      <MediaOptionsSelect
        :model-value="typeof modelValue === 'number' ? modelValue : null"
        :state="mediaOptions"
        :empty-label="emptyImageLabel ?? 'Без изображения'"
        :label="label"
        :local-search="Boolean(loadOptions)"
        :disabled="disabled || upload.uploading.value"
        @update:model-value="emit('update:modelValue', $event)"
      />
      <UiImagePreview
        v-if="inlineUpload"
        :url="preview?.thumbnail_url || preview?.url || null"
        :alt="preview?.alt || label"
        class="mt-2 max-w-sm"
      />
      <MediaImagePreview
        v-else-if="previewUrl"
        :url="previewUrl"
        :alt="preview?.alt || label"
        class="mt-2 h-20 w-20 max-w-full"
      />
      <p
        v-if="modelValue && !preview && !selectionLoading && !selectionError"
        class="mt-1 text-sm text-gray-500"
        role="status"
      >
        Выбранный файл #{{ modelValue }} отсутствует в доступном списке.
        Выберите другой файл или обновите список.
      </p>
      <p
        v-if="loadOptions && !options.length"
        class="mt-1 text-sm text-gray-500"
        role="status"
      >
        Изображений пока нет.
      </p>
    </template>
    <MediaDocumentLibrary
      v-else
      v-model:query="documentQuery"
      :state="mediaOptions"
      :model-value="selected"
      :label="label"
      :disabled="disabled"
      @update:model-value="emit('update:modelValue', $event)"
    />
    <p v-if="selectionLoading" class="mt-1 text-sm text-gray-500" role="status">
      Загрузка выбранных файлов…
    </p>
    <template
      v-else-if="
        selectionError &&
        selectedFiles.length <
          (Array.isArray(modelValue) ? modelValue.length : 1)
      "
    >
      <UiNotification>{{ selectionError }}</UiNotification>
      <UiButton
        type="button"
        variant="secondary"
        size="sm"
        :disabled="disabled"
        @click="loadSelection"
        >Повторить загрузку выбранных файлов</UiButton
      >
    </template>
    <div
      v-if="canManage && inlineUpload"
      class="mt-4 space-y-3"
      :class="{ 'rounded-lg border border-gray-200 p-3': kind === 'image' }"
    >
      <MediaReferenceUpload
        :upload="upload"
        :kind="kind"
        :label="label"
        :disabled="disabled"
      />
      <UiNotification v-if="upload.error.value">
        {{ upload.error.value }}
      </UiNotification>
      <UiNotification v-if="upload.success.value" tone="success">
        {{ upload.success.value }}
      </UiNotification>
    </div>
    <p v-else-if="canManage && !loadOptions" class="mt-1 text-xs text-gray-500">
      Загрузка новых файлов доступна в разделе «Медиатека».
    </p>
  </div>
</template>
