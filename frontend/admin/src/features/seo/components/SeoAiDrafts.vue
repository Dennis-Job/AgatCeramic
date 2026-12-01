<script setup lang="ts">
import { computed, nextTick, useId, useTemplateRef, watch } from 'vue'
import UiAlert from '../../../components/ui/UiAlert.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import { useSeoAiDrafts } from '../composables/useSeoAiDrafts'
import type { SeoAiDraft, SeoEntityType } from '../types/seo.types'

const props = defineProps<{
  type: SeoEntityType
  entityId: number
  disabled: boolean
}>()
const emit = defineEmits<{ apply: [draft: SeoAiDraft] }>()
const { variants, loading, error, generate, clear } = useSeoAiDrafts()
const announcement = computed(() => {
  if (loading.value) return 'Создаём черновики…'
  return variants.value.length ? 'Варианты готовы к просмотру.' : ''
})
const titleId = useId()
const helpId = useId()
const generateButton =
  useTemplateRef<InstanceType<typeof UiButton>>('generateButton')
let restoreFocus = false

function focusGenerate(): void {
  const button = generateButton.value?.$el as HTMLButtonElement | undefined
  button?.focus()
}

function requestDrafts(): void {
  restoreFocus = generateButton.value?.$el === document.activeElement
  void generate(props.type, props.entityId)
}

async function dismiss(): Promise<void> {
  clear()
  await nextTick()
  focusGenerate()
}

watch(
  loading,
  (busy) => {
    if (!busy && restoreFocus && document.activeElement === document.body)
      focusGenerate()
  },
  { flush: 'post' },
)
</script>

<template>
  <section
    :aria-labelledby="titleId"
    class="min-w-0 space-y-3 rounded-lg border border-gray-200 p-3 sm:p-4"
  >
    <h4 :id="titleId" class="text-sm font-bold text-gray-500">
      Черновики от ИИ
    </h4>
    <p :id="helpId" class="text-xs text-gray-500">
      Выберите вариант заголовка и описания, проверьте текст и сохраните
      изменения.
    </p>
    <div class="flex flex-wrap gap-2">
      <UiButton
        ref="generateButton"
        type="button"
        variant="secondary"
        size="sm"
        :aria-describedby="helpId"
        :disabled="disabled"
        :loading="loading"
        @click="requestDrafts"
      >
        Сгенерировать черновики
      </UiButton>
      <UiButton
        v-if="variants.length"
        type="button"
        variant="neutral-ghost"
        size="sm"
        :disabled="disabled"
        @click="dismiss"
      >
        Закрыть варианты
      </UiButton>
    </div>
    <p role="status" :class="loading ? 'text-sm text-gray-500' : 'sr-only'">
      {{ announcement }}
    </p>
    <UiAlert v-if="error">{{ error }}</UiAlert>
    <template v-if="variants.length">
      <ul class="space-y-2" aria-label="Варианты заголовка и описания">
        <li
          v-for="(draft, index) in variants"
          :key="draft.title + '\n' + draft.description"
          class="min-w-0 space-y-2 rounded-lg border border-gray-200 p-3 [overflow-wrap:anywhere]"
        >
          <p class="text-sm font-semibold text-gray-500">{{ draft.title }}</p>
          <p class="text-sm text-gray-500">{{ draft.description }}</p>
          <UiButton
            type="button"
            variant="primary-ghost"
            size="sm"
            :aria-label="`Перенести в поля — вариант ${index + 1}`"
            :disabled="disabled"
            @click="emit('apply', draft)"
          >
            Перенести в поля
          </UiButton>
        </li>
      </ul>
    </template>
  </section>
</template>
