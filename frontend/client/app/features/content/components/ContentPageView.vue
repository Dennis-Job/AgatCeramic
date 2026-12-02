<script setup lang="ts">
import { setResponseStatus } from 'h3'
import ContentPageBody from './ContentPageBody.vue'
import PageState from '~/components/shared/PageState.vue'
import PageIntro from '~/components/shared/PageIntro.vue'
import { contentPagePath, siteOrigin } from '#shared/utils/pageUrls'
import {
  canPublishStructuredData,
  jsonLdScript,
  schemaContext,
} from '~/utils/structuredData'

const props = defineProps<{
  slug: string
  fallbackTitle: string
  redirectOnMissing?: boolean
}>()
const {
  data: content,
  status,
  error,
  refresh,
} = await useContentPage(props.slug)
const missing = computed(() => error.value?.statusCode === 404)
const event = useRequestEvent()
const redirected =
  props.redirectOnMissing && missing.value && (await redirectMissingPage())
if (event && error.value && !redirected)
  setResponseStatus(event, missing.value ? 404 : 503)

const origin = siteOrigin(
  useRuntimeConfig().public.siteUrl || useRequestURL().origin,
)
const pageUrl = new URL(contentPagePath(props.slug)!, origin).toString()
const canonical = computed(() =>
  content.value && !error.value ? pageUrl : undefined,
)
const seo = computed(() => content.value?.seo)
const robots = computed(() =>
  error.value || content.value?.isIndexable === false
    ? 'noindex,follow'
    : 'index,follow',
)
useSeoMeta({
  title: () => seo.value?.title || `${props.fallbackTitle} — AgatCeramic`,
  description: () => seo.value?.description || undefined,
  ogTitle: () => seo.value?.ogTitle || seo.value?.title || props.fallbackTitle,
  ogDescription: () =>
    seo.value?.ogDescription || seo.value?.description || undefined,
  ogImage: () =>
    seo.value?.ogImage
      ? new URL(seo.value.ogImage, pageUrl).toString()
      : undefined,
  ogUrl: canonical,
  ogType: 'website',
  robots,
})
useHead(() => ({
  link: canonical.value ? [{ rel: 'canonical', href: canonical.value }] : [],
  script:
    status.value === 'success' &&
    content.value &&
    canPublishStructuredData(pageUrl, canonical.value, robots.value)
      ? [
          jsonLdScript({
            '@context': schemaContext,
            '@type':
              props.slug === 'contacts'
                ? 'ContactPage'
                : props.slug === 'about'
                  ? 'AboutPage'
                  : 'WebPage',
            name: content.value.title,
            description: seo.value?.description || undefined,
            url: pageUrl,
            inLanguage: 'ru-RU',
          }),
        ]
      : [],
}))
</script>

<template>
  <PageIntro v-if="!content" :title="fallbackTitle" :slug="slug" />
  <ContentPageBody v-if="content" :content="content" />
  <div v-else class="container">
    <PageState
      :title="
        missing
          ? 'Страница не опубликована'
          : error
            ? 'Страница временно недоступна'
            : 'Загрузка страницы'
      "
      :message="
        missing
          ? 'Содержимое этой страницы пока недоступно.'
          : error
            ? 'Не удалось загрузить содержимое. Попробуйте ещё раз позже.'
            : status === 'pending'
              ? 'Загружаем содержимое…'
              : 'Содержимое пока не опубликовано.'
      "
      :error="!!error && !missing"
      :loading="status === 'pending'"
      @retry="refresh()"
    />
  </div>
</template>
