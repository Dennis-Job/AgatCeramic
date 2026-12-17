<script setup lang="ts">
import { computed } from 'vue'
import UiField from '../../../components/ui/UiField.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiRichTextEditor from '../../../components/ui/UiRichTextEditor.vue'
import HomePageBodyEditor from '../../homepage/components/HomePageBodyEditor.vue'
import type { BodyContent, PageBlock } from '../types/block.types'
import { blankBlockData } from '../validation/blocks'
import AccordionBlockEditor from './AccordionBlockEditor.vue'
import MiniCatalogEditor from './MiniCatalogEditor.vue'
import SliderBlockEditor from './SliderBlockEditor.vue'

const props = defineProps<{ block: PageBlock; disabled: boolean }>()
const emit = defineEmits<{ dirty: [value: boolean]; busy: [value: boolean] }>()
const body = computed<BodyContent>(() => ({
  ...blankBlockData(),
  [props.block.type]: props.block.data,
}))
</script>

<template>
  <fieldset :disabled="disabled" class="min-w-0 space-y-4">
    <legend class="sr-only">Настройки блока</legend>
    <SliderBlockEditor
      v-if="block.type === 'hero'"
      v-model="block.data.slider_id"
      :disabled="disabled"
      @dirty="emit('dirty', $event)"
      @busy="emit('busy', $event)"
    />
    <template v-else-if="block.type === 'text'">
      <UiField label="Заголовок блока" required
        ><UiInput v-model="block.data.title" required maxlength="255"
      /></UiField>
      <div class="space-y-2">
        <p class="text-sm font-medium text-gray-500">Текст блока</p>
        <UiRichTextEditor
          v-model="block.data.content"
          v-model:body="block.data.body"
          label="Текст блока"
          :disabled="disabled"
        />
      </div>
    </template>
    <AccordionBlockEditor
      v-else-if="block.type === 'accordion'"
      :accordion="block.data"
      :disabled="disabled"
    />
    <template v-else-if="block.type === 'stores'">
      <UiField label="Заголовок блока" required
        ><UiInput v-model="block.data.title" required maxlength="255"
      /></UiField>
      <p class="text-sm text-gray-500">
        Адреса и часы работы берутся из опубликованных магазинов.
      </p>
    </template>
    <MiniCatalogEditor
      v-else-if="block.type === 'catalog'"
      :catalog="block.data"
      :disabled="disabled"
    />
    <HomePageBodyEditor
      v-else
      :content="body"
      :section="block.type"
      :disabled="disabled"
      hide-heading
      @pending="emit('dirty', $event)"
      @uploading="emit('busy', $event)"
    />
  </fieldset>
</template>
