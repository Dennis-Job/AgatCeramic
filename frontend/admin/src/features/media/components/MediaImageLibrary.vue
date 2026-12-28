<script setup lang="ts">
import { nextTick, ref } from 'vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiNotification from '../../../components/ui/UiNotification.vue'
import MediaOptionsSelect from './MediaOptionsSelect.vue'
import type { useMediaOptions } from '../composables/useMediaOptions'

const props = defineProps<{
  canSelect: boolean
  state: ReturnType<typeof useMediaOptions>
  modelValue: number | null
  label: string
  fallbackUrl?: string | null
  emptySelectionLabel?: string
  disabled?: boolean
  pending: boolean
  hasPreview: boolean
  viewerOpen: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [value: number | null] }>()
const { selectionLoading, selectionError, loadSelection } = props.state
const libraryOpen = ref(false)
const libraryButton = ref<InstanceType<typeof UiButton> | null>(null)
async function selectImage(value: number | null) {
  if (!props.canSelect || props.disabled || props.pending) return
  emit('update:modelValue', value)
  libraryOpen.value = false
  await nextTick()
  libraryButton.value?.$el.focus()
}
</script>

<template>
  <UiButton
    v-if="canSelect"
    ref="libraryButton"
    type="button"
    variant="surface"
    size="sm"
    :disabled="disabled || pending"
    :aria-expanded="libraryOpen"
    @click="libraryOpen = !libraryOpen"
    >{{
      libraryOpen ? 'Скрыть список изображений' : 'Выбрать из загруженных'
    }}</UiButton
  >
  <MediaOptionsSelect
    v-if="canSelect && libraryOpen"
    :model-value="modelValue"
    :state="state"
    :empty-label="
      fallbackUrl
        ? 'Исходное изображение'
        : emptySelectionLabel || 'Без изображения'
    "
    :label="label"
    :disabled="disabled || pending"
    @update:model-value="selectImage"
  />
  <p v-if="selectionLoading" class="text-xs text-gray-500" role="status">
    Загрузка выбранного изображения…
  </p>
  <template v-if="selectionError && !hasPreview && !viewerOpen">
    <UiNotification>{{ selectionError }}</UiNotification>
    <UiButton
      type="button"
      variant="secondary"
      size="sm"
      :disabled="disabled"
      @click="loadSelection"
      >Повторить загрузку</UiButton
    >
  </template>
</template>
