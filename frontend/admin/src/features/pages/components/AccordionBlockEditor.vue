<script setup lang="ts">
import { ArrowDown, ArrowUp, Plus, Trash2 } from '@lucide/vue'
import { computed, nextTick, ref, useId } from 'vue'
import ConfirmDialog from '../../../components/shared/ConfirmDialog.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiField from '../../../components/ui/UiField.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiRichTextEditor from '../../../components/ui/UiRichTextEditor.vue'
import type { AccordionBlock } from '../types/block.types'
import { createAccordionItem, moveBlock } from '../validation/blocks'

const props = defineProps<{ accordion: AccordionBlock; disabled: boolean }>()
const sectionLimit = 20
const titleId = useId()
const selectedId = ref<string>()
const removalId = ref<string>()
const items = computed(() => props.accordion.items)
const active = computed(
  () => items.value.find(({ id }) => id === selectedId.value) ?? items.value[0],
)

async function addItem() {
  const item = createAccordionItem()
  items.value.push(item)
  selectedId.value = item.id
  await nextTick()
  document.getElementById(titleId)?.focus()
}

async function moveItem(id: string, offset: -1 | 1) {
  moveBlock(items.value, id, offset)
  await nextTick()
  document.getElementById(`${titleId}-section-${id}`)?.focus()
}

async function removeItem() {
  const index = items.value.findIndex(({ id }) => id === removalId.value)
  if (index < 0 || items.value.length <= 1) return
  items.value.splice(index, 1)
  selectedId.value = (items.value[index] ?? items.value.at(-1))?.id
  removalId.value = undefined
  await nextTick()
  document.getElementById(titleId)?.focus()
}
</script>

<template>
  <div class="min-w-0 space-y-4">
    <UiField label="Заголовок блока (необязательно)">
      <UiInput v-model="accordion.title" maxlength="255" />
    </UiField>
    <div
      class="@container space-y-2"
      role="group"
      aria-label="Разделы гармошки"
    >
      <div
        v-for="(item, index) in items"
        :key="item.id"
        class="flex min-w-0 flex-wrap items-center justify-end gap-1 rounded-lg bg-gray-50 p-1"
      >
        <UiButton
          :id="`${titleId}-section-${item.id}`"
          size="sm"
          :variant="active?.id === item.id ? 'primary-ghost' : 'neutral-ghost'"
          class="min-w-0 grow basis-full justify-start text-left wrap-anywhere @xs:basis-0"
          :aria-pressed="active?.id === item.id"
          :disabled="disabled"
          @click="selectedId = item.id"
        >
          {{ index + 1 }}. {{ item.title.trim() || 'Новый раздел' }}
        </UiButton>
        <UiButton
          size="sm"
          variant="surface"
          :aria-label="`Поднять раздел ${index + 1}`"
          :disabled="disabled || index === 0"
          @click="moveItem(item.id, -1)"
        >
          <ArrowUp :size="16" aria-hidden="true" />
        </UiButton>
        <UiButton
          size="sm"
          variant="surface"
          :aria-label="`Опустить раздел ${index + 1}`"
          :disabled="disabled || index === items.length - 1"
          @click="moveItem(item.id, 1)"
        >
          <ArrowDown :size="16" aria-hidden="true" />
        </UiButton>
        <UiButton
          size="sm"
          variant="danger-ghost"
          :aria-label="`Удалить раздел ${index + 1}`"
          :disabled="disabled || items.length === 1"
          @click="removalId = item.id"
        >
          <Trash2 :size="16" aria-hidden="true" />
        </UiButton>
      </div>
      <UiButton
        size="sm"
        variant="secondary"
        :disabled="disabled || items.length >= sectionLimit"
        @click="addItem"
      >
        <Plus :size="16" aria-hidden="true" />
        Добавить раздел
      </UiButton>
      <p
        v-if="items.length >= sectionLimit"
        class="text-sm text-gray-500"
        role="status"
      >
        В гармошке может быть не более {{ sectionLimit }} разделов.
      </p>
    </div>
    <div v-if="active" :key="active.id" class="min-w-0 space-y-4">
      <UiField label="Заголовок раздела" required>
        <UiInput
          :id="titleId"
          v-model="active.title"
          required
          maxlength="255"
        />
      </UiField>
      <div class="space-y-2">
        <p class="text-sm font-medium text-gray-500">
          Текст раздела <span aria-hidden="true">*</span>
        </p>
        <UiRichTextEditor
          v-model="active.content"
          label="Текст раздела"
          :disabled="disabled"
          required
        />
      </div>
    </div>
    <ConfirmDialog
      :open="Boolean(removalId)"
      title="Удалить раздел?"
      description="Заголовок и текст раздела будут удалены из черновика после сохранения."
      @close="removalId = undefined"
      @confirm="removeItem"
    />
  </div>
</template>
