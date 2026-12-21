<script setup lang="ts">
defineProps<{ as: 'article' | 'section'; equalColumns?: boolean }>()
</script>

<template>
  <component
    :is="as"
    class="media-split"
    :class="{ 'media-split--equal': equalColumns }"
  >
    <div class="media-split__copy">
      <slot />
    </div>
    <div v-if="$slots.media" class="media-split__media">
      <slot name="media" />
    </div>
  </component>
</template>

<style scoped>
.media-split {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  background: var(--color-beige);
}
.media-split__copy {
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: clamp(48px, 6vw, 96px);
  overflow-wrap: anywhere;
}
:slotted(.media-split__title) {
  align-self: flex-start;
  max-width: 100%;
  margin: 0 0 26px;
  font-size: clamp(28px, 3vw, 40px);
  font-weight: 500;
  line-height: 1.16;
}
.media-split__media {
  position: relative;
  min-height: 450px;
  overflow: hidden;
}
.media-split__media :slotted(img) {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
@media (width > 900px) {
  .media-split:has(> .media-split__media) {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
  }
  .media-split--equal:has(> .media-split__media) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (width <= 900px) {
  .media-split__copy {
    padding: 64px var(--page-gutter);
  }
  .media-split__media {
    height: 48vw;
    min-height: 350px;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .media-split__media :slotted(img) {
    transition: transform 1.2s var(--ease-out);
  }
  .media-split__media:hover :slotted(img) {
    transform: scale(1.05);
  }
}
</style>
