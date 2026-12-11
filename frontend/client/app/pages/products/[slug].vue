<script setup lang="ts">
import { setResponseStatus } from 'h3'
import ProductDetailView from '~/features/product/components/ProductDetail.vue'
import PageError from '~/components/shared/PageError.vue'
import PageState from '~/components/shared/PageState.vue'
import { fetchProduct, productPath } from '~/features/product/services/products'
import { productStructuredData } from '~/features/product/utils/productStructuredData'
import { canPublishStructuredData, jsonLdScript } from '~/utils/structuredData'
import { siteOrigin } from '#shared/utils/pageUrls'
const route = useRoute()
const slug = computed(() => String(route.params.slug || ''))
const { requestBase, publicBase } = usePublicApiConfig()
const {
  data: product,
  status,
  error,
  refresh,
} = await useAsyncData(
  () => 'product:' + slug.value,
  (_app, { signal }) =>
    fetchProduct(slug.value, requestBase, publicBase, signal),
)
const missing = computed(() => error.value?.statusCode === 404)
const event = useRequestEvent()
const redirected = missing.value && (await redirectMissingPage())
if (event && error.value && !redirected)
  setResponseStatus(event, missing.value ? 404 : 503)
const origin = siteOrigin(
  useRuntimeConfig().public.siteUrl || useRequestURL().origin,
)
const pageUrl = computed(() =>
  new URL(productPath(product.value?.slug || slug.value), origin).toString(),
)
const description = computed(
  () =>
    product.value?.description?.slice(0, 300) ||
    (product.value
      ? product.value.name +
        (product.value.brand ? '. ' + product.value.brand.name : '') +
        '. Фото и характеристики товара.'
      : ''),
)
const seo = computed(() => product.value?.seo)
const canonical = computed(() => {
  if (error.value || !product.value) return undefined
  const path = seo.value?.canonicalPath
  return path ? new URL(path, origin).toString() : pageUrl.value
})
const metaDescription = computed(
  () => seo.value?.description || description.value,
)
const robots = computed(() =>
  error.value || !product.value
    ? 'noindex,follow'
    : (seo.value?.robots ?? 'index,follow'),
)
useSeoMeta({
  title: () =>
    seo.value?.title ||
    (product.value
      ? product.value.name + ' — AgatCeramic'
      : 'Товар — AgatCeramic'),
  description: metaDescription,
  ogTitle: () =>
    seo.value?.ogTitle ||
    seo.value?.title ||
    product.value?.name ||
    'Товар — AgatCeramic',
  ogDescription: () => seo.value?.ogDescription || metaDescription.value,
  ogType: 'website',
  ogUrl: pageUrl,
  ogImage: () => {
    const image = seo.value?.ogImage || product.value?.image_url
    return image ? new URL(image, origin).toString() : undefined
  },
  robots,
})
useHead(() => ({
  link: canonical.value ? [{ rel: 'canonical', href: canonical.value }] : [],
  script:
    product.value &&
    status.value === 'success' &&
    canPublishStructuredData(pageUrl.value, canonical.value, robots.value)
      ? [
          jsonLdScript(
            productStructuredData(product.value, pageUrl.value, origin),
          ),
        ]
      : [],
}))
</script>
<template>
  <ProductDetailView v-if="product && !error" :product="product" />
  <PageError
    v-else-if="error"
    :status="missing ? 404 : 503"
    :title="missing ? 'Товар не найден' : 'Не удалось загрузить товар'"
    :message="
      missing
        ? 'Товар не опубликован или больше недоступен. Другие материалы можно посмотреть в каталоге.'
        : undefined
    "
    :retry="!missing"
    :retrying="status === 'pending'"
    @retry="refresh()"
  />
  <div v-else class="container">
    <PageState
      title="Карточка товара"
      message="Загружаем информацию о товаре…"
      loading
    />
  </div>
</template>
