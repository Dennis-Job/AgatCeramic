<script setup lang="ts">
import { setResponseStatus } from 'h3'
import ProductDetailView from '~/features/product/components/ProductDetail.vue'
import PageState from '~/components/shared/PageState.vue'
import { fetchProduct, productPath } from '~/features/product/services/products'
import { categoryPath, siteOrigin } from '#shared/utils/pageUrls'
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
  () => fetchProduct(slug.value, requestBase, publicBase),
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
  robots: () =>
    error.value || !product.value
      ? 'noindex,follow'
      : (seo.value?.robots ?? 'index,follow'),
})
useHead(() => ({
  link: canonical.value ? [{ rel: 'canonical', href: canonical.value }] : [],
  script: product.value
    ? [
        {
          type: 'application/ld+json',
          innerHTML: JSON.stringify([
            {
              '@context': 'https://schema.org',
              '@type': 'Product',
              name: product.value.name,
              sku: product.value.sku,
              description: description.value,
              url: pageUrl.value,
              image: product.value.images.map((image) =>
                new URL(image.url, origin).toString(),
              ),
              ...(product.value.brand
                ? {
                    brand: { '@type': 'Brand', name: product.value.brand.name },
                  }
                : {}),
              ...(product.value.price !== null
                ? {
                    offers: {
                      '@type': 'Offer',
                      priceCurrency: 'RUB',
                      price: product.value.price,
                      url: pageUrl.value,
                      availability:
                        'https://schema.org/' +
                        (product.value.in_stock ? 'InStock' : 'OutOfStock'),
                    },
                  }
                : {}),
            },
            {
              '@context': 'https://schema.org',
              '@type': 'BreadcrumbList',
              itemListElement: [
                {
                  '@type': 'ListItem',
                  position: 1,
                  name: 'Главная',
                  item: origin + '/',
                },
                {
                  '@type': 'ListItem',
                  position: 2,
                  name: product.value.category.name,
                  item: new URL(
                    categoryPath(product.value.category.slug),
                    origin,
                  ).toString(),
                },
                {
                  '@type': 'ListItem',
                  position: 3,
                  name: product.value.name,
                  item: pageUrl.value,
                },
              ],
            },
          ]).replace(/</g, '\\u003c'),
        },
      ]
    : [],
}))
</script>
<template>
  <ProductDetailView v-if="product" :product="product" />
  <div v-else class="container product-page-state">
    <h1>{{ missing ? 'Товар не найден' : 'Карточка товара' }}</h1>
    <PageState
      :title="
        missing
          ? 'Товар недоступен'
          : error
            ? 'Не удалось загрузить товар'
            : 'Загружаем товар…'
      "
      :message="
        missing
          ? 'Товар не опубликован или больше недоступен. Посмотрите другие материалы в каталоге.'
          : 'Попробуйте загрузить карточку ещё раз.'
      "
      :loading="status === 'pending'"
      :error="!!error && !missing"
      @retry="refresh()"
    /><NuxtLink to="/catalog">Перейти в каталог</NuxtLink>
  </div>
</template>
<style scoped>
.product-page-state {
  padding-block: 70px 100px;
}
.product-page-state h1 {
  margin: 0 0 30px;
  font-size: clamp(32px, 4vw, 48px);
  font-weight: 500;
  line-height: 1.2;
}
.product-page-state > a {
  display: inline-block;
  margin-top: 24px;
  padding-bottom: 4px;
  border-bottom: 1px solid var(--color-line);
  font-size: 13px;
}
</style>
