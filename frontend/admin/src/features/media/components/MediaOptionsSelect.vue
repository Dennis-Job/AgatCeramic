<script setup lang="ts">
import { computed } from 'vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiAlert from '../../../components/ui/UiAlert.vue'
import UiSelect from '../../../components/ui/UiSelect.vue'
import type { useMediaOptions } from '../composables/useMediaOptions'

const props = defineProps<{
  state: ReturnType<typeof useMediaOptions>
  label: string
  modelValue: number | null
  emptyLabel: string
  disabled?: boolean
  localSearch?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [value: number | null] }>()
const {
  options,
  selectedFiles,
  loading,
  error,
  hasMore,
  search,
  loadMore,
  retry,
} = props.state
const choices = computed(() => [
  { value: '', label: props.emptyLabel },
  ...options.value.map((item) => ({
    value: String(item.id),
    label: `${item.title} (#${item.id})`,
  })),
])
const selectionLabel = computed(() => {
  const file = selectedFiles.value[0]
  return file ? `${file.title} (#${file.id})` : `Файл #${props.modelValue}`
})
const status = computed(() => {
  if (loading.value) return 'Загрузка файлов…'
  if (!error.value && !options.value.length) return 'Изображения не найдены.'
  return ''
})
</script>

<template>
  <UiSelect
    :model-value="modelValue === null ? '' : String(modelValue)"
    :options="choices"
    :placeholder="selectionLabel"
    :accessible-name="label"
    :disabled="disabled"
    :remote-search="!localSearch"
    :search-status="status"
    :search-max-length="255"
    searchable
    teleport-menu
    @search="search"
    @update:model-value="
      emit('update:modelValue', $event ? Number($event) : null)
    "
  >
    <template v-if="!localSearch && (error || hasMore)" #footer>
      <UiAlert v-if="error && !loading" class="mb-1 break-words">{{
        error
      }}</UiAlert>
      <UiButton
        type="button"
        size="sm"
        variant="secondary"
        :aria-disabled="loading"
        @click="error ? retry() : loadMore()"
        >{{ error ? 'Повторить загрузку' : 'Показать ещё' }}</UiButton
      >
    </template>
  </UiSelect>
</template>
