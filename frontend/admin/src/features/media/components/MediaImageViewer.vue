<script setup lang="ts">
import { ref, useId, watch } from 'vue'
import { X } from '@lucide/vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiAlert from '../../../components/ui/UiAlert.vue'
import UiDialog from '../../../components/ui/UiDialog.vue'

const props = defineProps<{
  open: boolean
  image?: { url: string; alt?: string | null }
  label: string
}>()
const emit = defineEmits<{ close: [] }>()
const viewerTitleId = useId()
const viewerFailed = ref(false)
watch(
  () => props.open,
  () => {
    viewerFailed.value = false
  },
  { flush: 'sync' },
)
</script>

<template>
  <Teleport to="body">
    <UiDialog
      :open="open"
      :labelledby="viewerTitleId"
      overlay-class="z-[60] grid place-items-center"
      panel-class="media-image-viewer flex h-dvh w-full flex-col bg-white p-4 sm:p-6"
      @close="emit('close')"
    >
      <div class="flex shrink-0 items-center justify-between gap-4">
        <h2 :id="viewerTitleId" class="text-lg font-bold text-gray-500">
          Просмотр изображения
        </h2>
        <UiButton
          type="button"
          variant="surface"
          aria-label="Закрыть просмотр изображения"
          @click="emit('close')"
          ><X :size="20"
        /></UiButton>
      </div>
      <div class="mt-4 flex min-h-0 flex-1 items-center justify-center">
        <img
          v-if="image && !viewerFailed"
          :src="image.url"
          :alt="image.alt || label"
          class="h-full w-full object-contain"
          @error="viewerFailed = true"
        />
        <UiAlert v-else tone="error">Не удалось загрузить изображение.</UiAlert>
      </div>
    </UiDialog>
  </Teleport>
</template>

<style scoped>
:global(
  .admin-dialog-content.media-image-viewer:not(.admin-navigation-dialog-panel)
) {
  max-height: 100dvh;
  border-radius: 0;
}
</style>
