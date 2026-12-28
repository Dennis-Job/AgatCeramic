<script setup lang="ts">
import { computed } from 'vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiField from '../../../components/ui/UiField.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import type { useInlineMediaUpload } from '../composables/useInlineMediaUpload'
import type { Media } from '../types/media.types'

const props = defineProps<{
  upload: ReturnType<typeof useInlineMediaUpload>
  kind: Media['kind']
  disabled?: boolean
  buttonVariant?: 'primary' | 'secondary'
}>()
const emit = defineEmits<{ cancel: [] }>()
const controlsDisabled = computed(
  () => props.disabled || props.upload.uploading.value,
)
</script>

<template>
  <template v-if="upload.file.value">
    <UiField label="Название файла" required
      ><UiInput
        v-model="upload.title.value"
        maxlength="255"
        :disabled="controlsDisabled"
    /></UiField>
    <UiField
      v-if="kind === 'image'"
      label="Описание загружаемого изображения"
      required
      ><UiInput
        v-model="upload.alt.value"
        maxlength="255"
        :disabled="controlsDisabled"
    /></UiField>
    <div class="flex flex-wrap gap-2">
      <UiButton
        type="button"
        :variant="buttonVariant ?? 'primary'"
        size="sm"
        :loading="upload.uploading.value"
        :disabled="disabled"
        @click="upload.upload"
        >Загрузить и выбрать</UiButton
      >
      <UiButton
        type="button"
        variant="surface"
        size="sm"
        :disabled="controlsDisabled"
        @click="emit('cancel')"
        >Отменить выбор файла</UiButton
      >
    </div>
  </template>
</template>
