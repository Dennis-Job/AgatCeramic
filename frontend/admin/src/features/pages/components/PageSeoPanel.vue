<script setup lang="ts">
import { Globe } from '@lucide/vue'
import UiCard from '../../../components/ui/UiCard.vue'
import UiCheckbox from '../../../components/ui/UiCheckbox.vue'
import type { PagePayload } from '../types/page.types'
import PageSeoEditor from './PageSeoEditor.vue'

const form = defineModel<PagePayload>({ required: true })
defineProps<{ pageId: number; busy: boolean; resourceBusy: boolean }>()
const emit = defineEmits<{
  pending: [value: boolean]
  uploading: [value: boolean]
}>()
</script>

<template>
  <fieldset v-if="form.seo" :disabled="busy" class="min-w-0 space-y-3">
    <legend class="sr-only">SEO страницы</legend>
    <UiCard aria-label="Индексация страницы">
      <template #header>
        <h2 class="flex items-center gap-3 font-semibold text-gray-500">
          <Globe :size="20" class="shrink-0" aria-hidden="true" />Индексация
        </h2>
      </template>
      <UiCheckbox
        mode="boolean"
        :checked="form.is_indexable ?? true"
        :disabled="busy || resourceBusy"
        @update:checked="form.is_indexable = $event"
        >Разрешить индексацию поисковыми системами</UiCheckbox
      >
      <p class="mt-3 text-sm text-gray-500">
        Изменение индексации и SEO-параметров начнёт действовать после
        сохранения черновика и публикации страницы. Отключение индексации
        сохраняет заполненные поля.
      </p>
    </UiCard>
    <PageSeoEditor
      :key="pageId"
      v-model="form.seo"
      :disabled="busy || resourceBusy"
      @pending="emit('pending', $event)"
      @uploading="emit('uploading', $event)"
    />
  </fieldset>
</template>
