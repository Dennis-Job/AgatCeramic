<script setup lang="ts">
import { useImageFailure } from '~/composables/useImageFailure'

const props = defineProps<{
  title: string
  description?: string | null
  caption?: string
  image?: { url: string; alt: string }
  compactWithoutImage?: boolean
  standalone?: boolean
}>()

const headingId = useId()
const failedImage = useImageFailure(
  useTemplateRef<HTMLImageElement>('imageElement'),
  () => props.image?.url,
)
const hasImage = computed(() => !!props.image?.url && !failedImage.value)
const hasDescription = computed(() => !!props.description?.trim())
</script>

<template>
  <section
    v-if="standalone || (hasDescription && hasImage)"
    class="split-banner"
    :class="{
      'split-banner--without-image': !hasImage,
      'split-banner--compact': !hasImage && compactWithoutImage,
    }"
    :aria-labelledby="headingId"
  >
    <div class="split-banner__text">
      <div class="split-banner__identity">
        <p v-if="$slots.eyebrow" class="split-banner__eyebrow eyebrow">
          <slot name="eyebrow" />
        </p>
        <component
          :is="standalone ? 'h1' : 'h2'"
          :id="headingId"
          class="split-banner__heading"
          >{{ title }}</component
        >
        <p v-if="caption" class="split-banner__caption">{{ caption }}</p>
        <slot v-if="!hasImage" name="mark" :overlay="false" />
      </div>
      <p v-if="hasDescription" class="split-banner__description">
        {{ description }}
      </p>
      <slot name="action" />
    </div>
    <div v-if="image && hasImage" class="split-banner__media">
      <img
        ref="imageElement"
        :key="image.url"
        class="split-banner__image"
        :src="image.url"
        :alt="image.alt"
        width="960"
        height="800"
        sizes="(max-width: 900px) 100vw, 53vw"
        :loading="standalone ? 'eager' : 'lazy'"
        :fetchpriority="standalone ? 'high' : undefined"
        decoding="async"
        @error="failedImage = true"
      />
      <slot name="mark" :overlay="true" />
    </div>
  </section>
</template>

<style scoped>
.split-banner {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
  background: var(--color-beige);
}
.split-banner__text {
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-width: 0;
  padding: clamp(48px, 6vw, 96px);
  padding-left: max(
    clamp(48px, 6vw, 96px),
    calc((100vw - var(--content-width)) / 2 + var(--page-gutter))
  );
  overflow-wrap: anywhere;
}
.split-banner--without-image {
  grid-template-columns: minmax(0, 1fr);
}
.split-banner__heading {
  margin: 14px 0 18px;
  font-size: clamp(28px, 3vw, 40px);
  font-weight: 500;
  line-height: 1.25;
  letter-spacing: -0.02em;
  text-wrap: balance;
}
.split-banner__eyebrow {
  color: var(--color-ink-soft);
}
.split-banner__caption {
  margin-bottom: 20px;
  color: var(--color-ink-soft);
  font-size: 12px;
  line-height: 1.7;
}
.split-banner__description {
  max-width: 440px;
  margin-bottom: 28px;
  color: var(--color-ink-soft);
  font-size: 14px;
  line-height: 1.9;
  white-space: pre-line;
}
.split-banner__media {
  position: relative;
  min-height: 480px;
  overflow: hidden;
}
.split-banner__image {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.split-banner__identity {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.split-banner--compact .split-banner__text {
  width: min(100%, var(--content-width));
  margin-inline: auto;
  gap: 24px;
}
.split-banner--compact .split-banner__eyebrow,
.split-banner--compact .split-banner__description {
  margin: 0;
}
.split-banner--compact .split-banner__heading:last-child {
  margin-bottom: 0;
}
.split-banner--compact .split-banner__description {
  max-width: none;
}
@media (min-width: 901px) {
  .split-banner--compact .split-banner__text {
    --column-gap: clamp(28px, 4vw, 56px);
    flex-direction: row;
    align-items: center;
    justify-content: flex-start;
    gap: var(--column-gap);
    padding: clamp(60px, 9vw, 116px) clamp(48px, 7vw, 88px);
  }
  .split-banner--compact .split-banner__identity:not(:only-child) {
    flex: 0 0 33%;
  }
  .split-banner--compact .split-banner__heading {
    margin-top: 24px;
  }
  .split-banner--compact .split-banner__description {
    display: flex;
    align-items: center;
    align-self: stretch;
    flex: 1;
    min-width: 0;
    padding-left: var(--column-gap);
    border-left: 1px solid var(--color-line-strong);
    font-size: 15px;
  }
}
@media (max-width: 900px) {
  .split-banner {
    grid-template-columns: minmax(0, 1fr);
  }
  .split-banner__text {
    padding: 48px var(--page-gutter);
  }
  .split-banner__media {
    min-height: 0;
    aspect-ratio: 6 / 5;
  }
}
</style>
