<script setup lang="ts">
import SplitBanner from '~/components/shared/SplitBanner.vue'
import { useImageFailure } from '~/composables/useImageFailure'
import type { PublicBrand } from '../types/brand'

const props = defineProps<{ brand?: PublicBrand }>()
const logoFailed = useImageFailure(
  useTemplateRef<HTMLImageElement>('logo'),
  () => props.brand?.logoUrl,
)
</script>

<template>
  <SplitBanner
    :title="brand?.name || 'Бренд'"
    :description="brand?.description"
    :image="
      brand?.coverUrl ? { url: brand.coverUrl, alt: brand.coverAlt } : undefined
    "
    compact-without-image
    standalone
  >
    <template #eyebrow><NuxtLink to="/">AgatCeramic</NuxtLink></template>
    <template #mark="{ overlay }">
      <div
        v-if="brand?.logoUrl && !logoFailed"
        class="brand-mark"
        :class="{ 'brand-mark--overlay': overlay }"
      >
        <img
          ref="logo"
          :key="brand.logoUrl"
          :src="brand.logoUrl"
          :alt="brand.logoAlt"
          @error="logoFailed = true"
        />
      </div>
    </template>
  </SplitBanner>
</template>

<style scoped>
.brand-mark {
  display: flex;
  align-items: center;
  min-height: 40px;
}
.brand-mark img {
  max-width: 160px;
  max-height: 64px;
  object-fit: scale-down;
}
.brand-mark--overlay {
  position: absolute;
  right: clamp(16px, 2.4vw, 32px);
  bottom: clamp(16px, 2.4vw, 32px);
  padding: 12px 14px;
  background: var(--color-white);
}
</style>
