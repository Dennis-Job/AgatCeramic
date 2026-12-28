<script setup lang="ts">
import { FileText, Globe, Settings } from '@lucide/vue'
import UiCard from '../../../components/ui/UiCard.vue'
import UiField from '../../../components/ui/UiField.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiTextarea from '../../../components/ui/UiTextarea.vue'
import type { ContentPage, PagePayload } from '../types/page.types'
import { systemPageSlugs } from '../validation/page'
import { slugPattern } from '../../catalog/validation/slug'
import PageIntroEditor from './PageIntroEditor.vue'

const form = defineModel<PagePayload>({ required: true })
defineProps<{ page: ContentPage; busy: boolean; resourceBusy: boolean }>()
const emit = defineEmits<{
  pending: [value: boolean]
  uploading: [value: boolean]
}>()
</script>

<template>
  <fieldset :disabled="busy" class="min-w-0 space-y-3">
    <legend class="sr-only">Основные настройки страницы</legend>
    <UiCard aria-label="Настройки страницы">
      <template #header>
        <h2 class="flex items-center gap-3 font-semibold text-gray-500">
          <Settings :size="20" class="shrink-0" aria-hidden="true" />Настройки
          страницы
        </h2>
      </template>
      <div class="grid gap-3 sm:grid-cols-2">
        <UiField label="Название страницы" required
          ><UiInput v-model="form.title" required maxlength="255"
        /></UiField>
        <UiField
          label="Адрес страницы (slug)"
          required
          :help="
            systemPageSlugs.includes(page.slug)
              ? 'Адрес системной страницы закреплён.'
              : 'Латинские строчные буквы, цифры и дефисы.'
          "
          ><UiInput
            v-model="form.slug"
            :disabled="systemPageSlugs.includes(page.slug)"
            required
            :pattern="slugPattern"
            maxlength="255"
        /></UiField>
      </div>
    </UiCard>
    <PageIntroEditor
      :key="page.id"
      :model-value="form.intro ?? null"
      :has-hero="form.blocks?.find((block) => block.enabled)?.type === 'hero'"
      :disabled="busy || resourceBusy"
      @update:model-value="form.intro = $event"
      @pending="emit('pending', $event)"
      @uploading="emit('uploading', $event)"
    />
    <UiCard aria-label="Содержимое страницы">
      <template #header>
        <h2 class="flex items-center gap-3 font-semibold text-gray-500">
          <FileText :size="20" class="shrink-0" aria-hidden="true" />Содержимое
          страницы
        </h2>
      </template>
      <UiField
        label="Текст страницы"
        help="Обычный текст. HTML будет показан как текст."
        ><UiTextarea v-model="form.body" compact rows="5" maxlength="100000"
      /></UiField>
    </UiCard>
  </fieldset>
  <UiCard v-if="$slots['settings-actions']" aria-label="Публикация страницы">
    <template #header>
      <h2 class="flex items-center gap-3 font-semibold text-gray-500">
        <Globe :size="20" class="shrink-0" aria-hidden="true" />Публикация
      </h2>
    </template>
    <div class="flex flex-wrap gap-2">
      <slot name="settings-actions" />
    </div>
  </UiCard>
</template>
