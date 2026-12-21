<script setup lang="ts">
import type { HomePageContent } from '~/types/homePage'
import MediaSplit from '~/components/shared/MediaSplit.vue'

defineProps<{ content: HomePageContent['about'] }>()
</script>

<template>
  <MediaSplit
    id="about"
    as="section"
    class="home-about"
    aria-labelledby="home-about-title"
  >
    <span class="eyebrow">{{ content.eyebrow }}</span>
    <h2 id="home-about-title" class="media-split__title">
      {{ content.title }}
    </h2>
    <p>{{ content.description }}</p>
    <NuxtLink
      v-if="content.linkUrl"
      :to="content.linkUrl"
      class="home-about__link"
    >
      {{ content.linkLabel }} <span aria-hidden="true">→</span>
    </NuxtLink>
    <template #media>
      <img
        v-if="content.image"
        :src="content.image"
        :alt="content.imageAlt"
        width="1280"
        height="853"
        loading="lazy"
      />
    </template>
  </MediaSplit>
</template>

<style scoped>
.home-about {
  scroll-margin-top: 78px;
}
.home-about h2 {
  margin-top: 14px;
}
.home-about p {
  max-width: 480px;
  margin: 0 0 36px;
  color: var(--color-ink-soft);
  font-size: 14px;
  line-height: 1.9;
}
.home-about__link {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  border-bottom: 1px solid var(--color-ink);
  padding-bottom: 8px;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.2em;
  text-transform: uppercase;
}
</style>
