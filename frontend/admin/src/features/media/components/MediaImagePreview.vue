<script setup lang="ts">
import { ref, watch } from 'vue'
import { ImageOff } from '@lucide/vue'

const props = defineProps<{ url: string | null; alt: string; lazy?: boolean }>()
const failed = ref(false)
watch(
  () => props.url,
  () => {
    failed.value = false
  },
)
</script>

<template>
  <div
    class="flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gray-50 text-gray-500"
    :aria-hidden="alt === '' ? 'true' : undefined"
  >
    <img
      v-if="url && !failed"
      :src="url"
      :alt="alt"
      :loading="lazy ? 'lazy' : undefined"
      class="h-full w-full object-contain"
      @error="failed = true"
    />
    <span
      v-else
      role="status"
      :aria-label="`Не удалось показать изображение: ${alt}`"
      ><ImageOff :size="24" aria-hidden="true"
    /></span>
  </div>
</template>
