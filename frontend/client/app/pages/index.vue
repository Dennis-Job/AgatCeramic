<script setup lang="ts">
import HomePage from '~/features/home/components/HomePage.vue'
import PageError from '~/components/shared/PageError.vue'
import { setResponseStatus } from 'h3'
import { siteOrigin } from '#shared/utils/pageUrls'
import type { SiteAppearance } from '~/types/siteAppearance'
import { safeLink } from '~/utils/siteUrls'
import {
  canPublishStructuredData,
  jsonLdScript,
  schemaContext,
} from '~/utils/structuredData'

const siteName = 'AgatCeramic'
const { data: appearance } = useNuxtData<SiteAppearance>('site-appearance')
const { data: content, status, error, refresh } = await useHomePageContent()
const failureStatus = computed(() =>
  error.value?.statusCode === 404 ? 404 : 503,
)
const event = useRequestEvent()
if (event && error.value) {
  setResponseStatus(event, failureStatus.value)
}

const origin = siteOrigin(
  useRuntimeConfig().public.siteUrl || useRequestURL().origin,
)
const canonicalUrl = new URL('/', origin).toString()
const canonical = computed(() =>
  content.value && !error.value ? canonicalUrl : undefined,
)
const seo = computed(() => content.value?.seo)
const imageUrl = computed(() => {
  const image = seo.value?.ogImage || content.value?.heroSlides[0]?.image
  return image ? new URL(image, canonicalUrl).toString() : undefined
})
const robots = computed(() =>
  error.value
    ? 'noindex'
    : content.value?.isIndexable === false
      ? 'noindex,follow'
      : 'index,follow',
)

useSeoMeta({
  title: () => seo.value?.title || siteName,
  description: () => seo.value?.description || undefined,
  ogTitle: () => seo.value?.ogTitle || seo.value?.title || siteName,
  ogDescription: () =>
    seo.value?.ogDescription || seo.value?.description || undefined,
  ogImage: imageUrl,
  ogUrl: canonical,
  ogType: 'website',
  robots,
})

const structuredData = computed(() => {
  if (
    status.value !== 'success' ||
    !canPublishStructuredData(canonicalUrl, canonical.value, robots.value)
  )
    return []

  const organizationId = `${canonicalUrl}#organization`
  const logo = safeLink(appearance.value?.header.logoUrl, { allowHttp: true })

  return [
    jsonLdScript([
      {
        '@context': schemaContext,
        '@type': 'WebSite',
        '@id': `${canonicalUrl}#website`,
        name: siteName,
        url: canonicalUrl,
        inLanguage: 'ru-RU',
        description: seo.value?.description || undefined,
        publisher: { '@id': organizationId },
      },
      {
        '@context': schemaContext,
        '@type': 'Organization',
        '@id': organizationId,
        name: siteName,
        url: canonicalUrl,
        logo: logo ? new URL(logo, origin).toString() : undefined,
      },
    ]),
  ]
})
useHead(() => ({
  link: canonical.value ? [{ rel: 'canonical', href: canonical.value }] : [],
  script: structuredData.value,
}))
</script>

<template>
  <HomePage v-if="content && !error" :content="content" />
  <PageError
    v-else-if="error"
    :status="failureStatus"
    title="Главная страница временно недоступна"
    retry
    :retrying="status === 'pending'"
    @retry="refresh()"
  />
  <section v-else class="home-unavailable container" role="status">
    <h1>Главная страница</h1>
    <p v-if="status === 'pending'">Загружаем содержимое…</p>
    <p v-else>Для главной страницы пока нет опубликованного содержимого.</p>
  </section>
</template>

<style scoped>
.home-unavailable {
  min-height: 60vh;
  padding-block: 100px;
}
.home-unavailable h1 {
  margin: 0 0 16px;
  font-size: clamp(28px, 4vw, 44px);
  font-weight: 500;
}
.home-unavailable p {
  color: var(--color-muted);
  line-height: 1.7;
}
</style>
