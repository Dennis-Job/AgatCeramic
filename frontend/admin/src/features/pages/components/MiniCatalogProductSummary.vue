<script setup lang="ts">
import UiImagePreview from '../../../components/ui/UiImagePreview.vue'

defineProps<{
  name: string
  imageUrl: string | null
  detail?: string
}>()
</script>

<template>
  <div class="flex min-w-0 flex-1 items-center gap-3">
    <UiImagePreview :url="imageUrl" alt="" compact />
    <div class="min-w-0 text-sm wrap-anywhere">
      <p class="font-semibold text-gray-700">{{ name }}</p>
      <p v-if="detail" class="text-gray-600">{{ detail }}</p>
    </div>
  </div>
</template>
