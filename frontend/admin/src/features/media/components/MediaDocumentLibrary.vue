<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import UiAlert from '../../../components/ui/UiAlert.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiCheckbox from '../../../components/ui/UiCheckbox.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import type { useMediaOptions } from '../composables/useMediaOptions'

const props = defineProps<{
  state: ReturnType<typeof useMediaOptions>
  modelValue: number[]
  label: string
  disabled?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [value: number[]] }>()
const {
  options,
  selectedFiles,
  loading,
  error,
  hasMore,
  search,
  retry,
  loadMore,
} = props.state
const query = defineModel<string>('query', { required: true })
const searchInput = ref<InstanceType<typeof UiInput> | null>(null)
const pageAction = ref<InstanceType<typeof UiButton> | null>(null)
const visibleDocuments = computed(() => {
  const resultIds = new Set(options.value.map((item) => item.id))
  return [
    ...selectedFiles.value.filter((item) => !resultIds.has(item.id)),
    ...options.value,
  ]
})
watch(query, search)
watch([error, hasMore], ([listError, more]) => {
  if (!listError && !more && pageAction.value?.$el === document.activeElement)
    void nextTick(() => searchInput.value?.$el.querySelector('input')?.focus())
})
function toggle(id: number, checked: boolean) {
  if (props.disabled) return
  emit(
    'update:modelValue',
    checked
      ? [...new Set([...props.modelValue, id])]
      : props.modelValue.filter((value) => value !== id),
  )
}
</script>

<template>
  <div class="mt-2 space-y-2">
    <UiInput
      ref="searchInput"
      v-model="query"
      type="search"
      :aria-label="`Поиск: ${label}`"
      placeholder="Название или номер файла"
      maxlength="255"
      :disabled="disabled"
      @keydown.enter.prevent
    />
    <div
      v-if="visibleDocuments.length"
      class="max-h-44 space-y-2 overflow-y-auto rounded-lg border border-gray-200 p-3"
    >
      <div
        v-for="item in visibleDocuments"
        :key="item.id"
        class="flex flex-wrap items-center gap-2"
      >
        <UiCheckbox
          mode="boolean"
          :checked="modelValue.includes(item.id)"
          :disabled="disabled"
          :accessible-name="`${item.title}, файл ${item.id}`"
          class="relative min-w-0 flex-1"
          @update:checked="toggle(item.id, $event)"
          ><span class="break-words [overflow-wrap:anywhere]"
            >{{ item.title }} · #{{ item.id }}</span
          ></UiCheckbox
        >
        <a
          :href="item.url"
          target="_blank"
          rel="noopener noreferrer"
          :aria-label="`Открыть документ ${item.title}, файл ${item.id}`"
          class="text-sm text-primary-500 underline admin-focus"
          >Открыть</a
        >
      </div>
    </div>
    <p v-if="loading" class="text-sm text-gray-500" role="status">
      Загрузка файлов…
    </p>
    <p
      v-else-if="!error && !options.length"
      class="text-sm text-gray-500"
      role="status"
    >
      Документы не найдены.
    </p>
    <UiAlert v-if="error && !loading" class="break-words">{{ error }}</UiAlert>
    <UiButton
      v-if="error || hasMore"
      ref="pageAction"
      type="button"
      variant="secondary"
      size="sm"
      :disabled="disabled"
      :aria-disabled="loading"
      @click="error ? retry() : loadMore()"
      >{{ error ? 'Повторить загрузку' : 'Показать ещё' }}</UiButton
    >
  </div>
</template>
