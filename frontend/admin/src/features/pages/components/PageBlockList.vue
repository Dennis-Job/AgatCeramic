<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowUp, ArrowDown, Trash2, ChevronRight, Layers } from '@lucide/vue'
import UiBadge from '../../../components/ui/UiBadge.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiCard from '../../../components/ui/UiCard.vue'
import UiEmptyState from '../../../components/ui/UiEmptyState.vue'
import UiSelect from '../../../components/ui/UiSelect.vue'
import type { BlockType, PageBlock } from '../types/block.types'
import { blockLabels, canAddBlock } from '../validation/blocks'

const props = defineProps<{
  blocks: PageBlock[]
  selectedId?: string
  dirty: boolean
  busy: boolean
  resourceDirty: boolean
}>()
const emit = defineEmits<{
  select: [id: string]
  add: [type: BlockType]
  move: [id: string, offset: -1 | 1]
  remove: [id: string]
}>()
const adding = ref<BlockType>('text')
const allowed = computed(() =>
  Object.entries(blockLabels)
    .filter(([type]) => canAddBlock(type, props.blocks))
    .map(([value, label]) => ({ value, label })),
)
watch(allowed, (options) => {
  if (!options.some((option) => option.value === adding.value))
    adding.value = (options[0]?.value ?? 'text') as BlockType
})
</script>

<template>
  <UiCard aria-labelledby="page-blocks-title">
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="page-blocks-title"
          class="flex items-center gap-3 font-semibold text-gray-500"
        >
          <Layers :size="20" class="shrink-0" aria-hidden="true" />Блоки
          страницы
        </h2>
        <UiBadge :tone="dirty ? 'warning' : 'neutral'">{{
          dirty ? 'Не сохранено' : 'Сохранённый черновик'
        }}</UiBadge>
      </div>
    </template>
    <div
      class="grid grid-cols-1 gap-1"
      role="group"
      aria-label="Порядок блоков"
    >
      <div
        v-for="(block, index) in blocks"
        :key="block.id"
        class="flex min-w-0 flex-wrap items-center gap-1 rounded-lg p-1"
        :class="selectedId === block.id ? 'bg-primary-50' : 'bg-gray-50'"
      >
        <UiButton
          :variant="selectedId === block.id ? 'primary-ghost' : 'neutral-ghost'"
          size="sm"
          class="min-w-0 flex-1 justify-start break-words text-left"
          :aria-pressed="selectedId === block.id"
          :disabled="resourceDirty || busy"
          @click="emit('select', block.id)"
          >{{ index + 1 }}. {{ blockLabels[block.type]
          }}{{ block.enabled ? '' : ' · Выключен'
          }}<ChevronRight
            :size="16"
            class="ml-auto shrink-0"
            aria-hidden="true"
        /></UiButton>
        <UiButton
          variant="surface"
          size="sm"
          :aria-label="`Поднять блок ${index + 1}`"
          :disabled="index === 0 || busy || resourceDirty"
          @click="emit('move', block.id, -1)"
          ><ArrowUp :size="16" aria-hidden="true"
        /></UiButton>
        <UiButton
          variant="surface"
          size="sm"
          :aria-label="`Опустить блок ${index + 1}`"
          :disabled="index === blocks.length - 1 || busy || resourceDirty"
          @click="emit('move', block.id, 1)"
          ><ArrowDown :size="16" aria-hidden="true"
        /></UiButton>
        <UiButton
          variant="danger-ghost"
          size="sm"
          :aria-label="`Удалить блок ${index + 1}`"
          :disabled="busy || resourceDirty"
          @click="emit('remove', block.id)"
          ><Trash2 :size="16" aria-hidden="true"
        /></UiButton>
      </div>
    </div>
    <UiEmptyState
      v-if="!blocks.length"
      label="Блоков пока нет. Добавьте первый блок."
    />
    <div class="mt-4 flex min-w-0 flex-wrap items-center gap-2">
      <UiSelect
        v-model="adding"
        teleport-menu
        class="min-w-0 flex-1"
        :options="allowed"
        accessible-name="Тип нового блока"
        :disabled="busy || resourceDirty || blocks.length >= 40"
      />
      <UiButton
        variant="secondary"
        size="sm"
        :disabled="busy || resourceDirty || blocks.length >= 40"
        @click="emit('add', adding)"
        >Добавить блок</UiButton
      >
    </div>
    <p
      v-if="blocks.length >= 40"
      class="mt-2 text-sm text-gray-500"
      role="status"
    >
      На странице может быть не более 40 блоков.
    </p>
  </UiCard>
</template>
