<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { Trash2 } from '@lucide/vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiCheckbox from '../../../components/ui/UiCheckbox.vue'
import UiImagePreview from '../../../components/ui/UiImagePreview.vue'
import UiNotification from '../../../components/ui/UiNotification.vue'
import { useAuthStore } from '../../../stores/auth'
import { useInlineMediaUpload } from '../composables/useInlineMediaUpload'
import { useMediaOptions } from '../composables/useMediaOptions'
import type { Media } from '../types/media.types'
import { contentImageUrl } from '../utils/contentImageUrl'
import MediaImageUpload from './MediaImageUpload.vue'
import MediaImageLibrary from './MediaImageLibrary.vue'
import MediaImageViewer from './MediaImageViewer.vue'

const props = defineProps<{
  label: string
  modelValue: number | null
  initialFile?: Media | null
  disabled?: boolean
  uploadSuccessMessage?: string
  previewLabel?: string
  removeLabel?: string
  requireManagePermission?: boolean
  uploadLabel?: string
  compact?: boolean
  fallbackUrl?: string | null
  fallbackAlt?: string
  emptySelectionLabel?: string
}>()
const emit = defineEmits<{
  'update:modelValue': [value: number | null]
  pending: [value: boolean]
  uploading: [value: boolean]
  previewOpen: [value: boolean]
}>()
const auth = useAuthStore()
const canUpload = computed(() => auth.hasPermission('media.manage'))
const canPreview = computed(
  () =>
    auth.hasPermission('catalog.manage') ||
    auth.hasPermission('content.manage'),
)
const canSelect = computed(
  () => canUpload.value || (!props.requireManagePermission && canPreview.value),
)
const mediaOptions = useMediaOptions('image', {
  canBrowse: canSelect,
  canReadSelection: () => canUpload.value || canPreview.value,
  selection: () => props.modelValue,
  initialFiles: () => (props.initialFile ? [props.initialFile] : undefined),
})
const { selectedFiles, selectionLoading, remember } = mediaOptions
const viewerOpen = ref(false)
const noImage = ref(props.modelValue === null)
const noImageControl = ref<InstanceType<typeof UiCheckbox> | null>(null)
const previousImage = ref(props.modelValue)
const preview = computed(() => selectedFiles.value[0])
const displayedImage = computed(() =>
  props.modelValue !== null
    ? preview.value
    : props.fallbackUrl
      ? {
          url: contentImageUrl(props.fallbackUrl)!,
          thumbnail_url: null,
          alt: props.fallbackAlt,
        }
      : undefined,
)
const upload = useInlineMediaUpload(
  'image',
  (media) => {
    remember(media)
    emit('update:modelValue', media.id)
  },
  props.uploadSuccessMessage,
)
const controlsDisabled = computed(
  () => props.disabled || upload.uploading.value,
)
watch(
  () => props.modelValue,
  (value) => {
    if (value !== null) previousImage.value = value
    noImage.value = value === null && !upload.file.value
  },
)
watch(
  () => Boolean(upload.file.value) || upload.uploading.value,
  (value) => emit('pending', value),
)
watch(upload.uploading, (value) => emit('uploading', value))
watch(
  viewerOpen,
  (value) => {
    if (value) upload.success.value = ''
    emit('previewOpen', value)
  },
  { flush: 'sync' },
)
onBeforeUnmount(() => {
  emit('pending', false)
  emit('uploading', false)
  emit('previewOpen', false)
})
function toggleNoImage(value: boolean) {
  if (controlsDisabled.value) return
  noImage.value = value
  if (value) {
    upload.cancel()
    upload.success.value = ''
    emit('update:modelValue', null)
  } else if (previousImage.value !== null) {
    emit('update:modelValue', previousImage.value)
  }
}
function selectImage(value: number | null) {
  if (!canSelect.value || controlsDisabled.value || upload.file.value) return
  noImage.value = value === null
  emit('update:modelValue', value)
}
async function removeImage() {
  if (controlsDisabled.value || !canSelect.value) return
  toggleNoImage(true)
  await nextTick()
  noImageControl.value?.$el.querySelector('input')?.focus()
}
</script>

<template>
  <div class="min-w-0 space-y-3" :class="{ 'image-editor-compact': compact }">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-sm font-medium text-gray-500">{{ label }}</p>
      <UiCheckbox
        v-if="canSelect && (!fallbackUrl || previousImage !== null)"
        ref="noImageControl"
        mode="boolean"
        :checked="noImage"
        :disabled="controlsDisabled"
        @update:checked="toggleNoImage"
        >{{
          fallbackUrl
            ? 'Использовать исходное изображение'
            : emptySelectionLabel || 'Без изображения'
        }}</UiCheckbox
      >
    </div>
    <p v-if="!canSelect" class="text-sm text-gray-500" role="status">
      Выбор и загрузка доступны сотруднику с правом управления медиа.
    </p>
    <div
      class="grid items-start gap-4"
      :class="
        compact
          ? 'sm:grid-cols-[5rem_minmax(0,1fr)]'
          : 'sm:grid-cols-[8rem_minmax(0,1fr)]'
      "
    >
      <div class="min-w-0">
        <div v-if="displayedImage" class="image-editor-photo">
          <UiButton
            type="button"
            variant="surface"
            class="image-editor-preview"
            :aria-label="previewLabel || 'Увеличить изображение категории'"
            @click="viewerOpen = true"
          >
            <UiImagePreview
              :url="displayedImage.thumbnail_url || displayedImage.url"
              :alt="displayedImage.alt || label"
              :compact="compact"
            />
          </UiButton>
          <UiButton
            v-if="canSelect && modelValue !== null"
            type="button"
            variant="danger-ghost"
            size="sm"
            class="image-editor-remove"
            :aria-label="removeLabel || 'Убрать изображение категории'"
            tooltip="Убрать изображение"
            :disabled="controlsDisabled"
            @click.stop="removeImage"
            ><Trash2 :size="18" aria-hidden="true"
          /></UiButton>
        </div>
        <UiImagePreview
          v-else
          :url="null"
          :alt="label"
          :compact="compact"
          class="image-editor-preview"
        />
        <p
          v-if="modelValue && !preview && !selectionLoading"
          class="mt-2 text-xs text-gray-500"
          role="status"
        >
          Выбран файл #{{ modelValue }}. Предпросмотр недоступен.
        </p>
        <p v-if="fallbackUrl" class="mt-2 text-xs text-gray-500">
          {{
            modelValue !== null ? 'Файл из медиатеки' : 'Исходное изображение'
          }}
        </p>
      </div>
      <div class="min-w-0 space-y-3">
        <MediaImageUpload
          v-if="canUpload"
          :upload="upload"
          :label="label"
          :upload-label="uploadLabel"
          :disabled="disabled"
          @chosen="noImage = false"
          @cancelled="noImage = modelValue === null"
        />
        <MediaImageLibrary
          :can-select="canSelect"
          :state="mediaOptions"
          :model-value="modelValue"
          :label="label"
          :fallback-url="fallbackUrl"
          :empty-selection-label="emptySelectionLabel"
          :disabled="controlsDisabled"
          :pending="Boolean(upload.file.value)"
          :has-preview="Boolean(preview)"
          :viewer-open="viewerOpen"
          @update:model-value="selectImage"
        />
        <UiNotification v-if="upload.error.value && !viewerOpen">{{
          upload.error.value
        }}</UiNotification>
        <UiNotification v-if="upload.success.value" tone="success">{{
          upload.success.value
        }}</UiNotification>
        <slot name="details" />
      </div>
    </div>
    <MediaImageViewer
      :open="viewerOpen"
      :image="displayedImage"
      :label="label"
      @close="viewerOpen = false"
    />
  </div>
</template>

<style scoped>
.image-editor-preview {
  display: flex;
  width: var(--media-image-preview-size, calc(var(--admin-spacing-4) * 8));
  max-width: 100%;
  padding: 0;
  aspect-ratio: 1;
}
.image-editor-preview :deep(img) {
  object-fit: contain;
}
.image-editor-preview :deep(.aspect-\[16\/9\]) {
  aspect-ratio: 1;
  height: 100%;
}
.image-editor-photo {
  position: relative;
  width: var(--media-image-preview-size, calc(var(--admin-spacing-4) * 8));
  max-width: 100%;
}
.image-editor-compact {
  --media-image-preview-size: calc(var(--admin-spacing-4) * 5);
}
.image-editor-compact .image-editor-preview {
  height: var(--media-image-preview-size);
}
.image-editor-compact .image-editor-preview :deep(.ui-image-preview-compact) {
  width: 100%;
  height: 100%;
}
.image-editor-remove {
  position: absolute;
  top: var(--admin-spacing-1);
  right: var(--admin-spacing-1);
  width: var(--admin-control-height-sm);
  height: var(--admin-control-height-sm);
  padding: 0;
  background: var(--color-white);
  opacity: 0;
  pointer-events: none;
}
.image-editor-photo:hover .image-editor-remove,
.image-editor-photo:focus-within .image-editor-remove {
  opacity: 1;
  pointer-events: auto;
}
@media (hover: none) {
  .image-editor-remove {
    opacity: 1;
    pointer-events: auto;
  }
}
</style>
