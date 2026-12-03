<script setup lang="ts">
import { setResponseStatus } from 'h3'
import PageIntro from '~/components/shared/PageIntro.vue'
import PageError from '~/components/shared/PageError.vue'
import PageState from '~/components/shared/PageState.vue'
import CatalogPageBody from '~/features/catalog/components/CatalogPageBody.vue'
import { fetchPublicCategory } from '~/features/catalog/services/categories'

definePageMeta({ key: (route) => route.path })
const route = useRoute()
const slug = computed(() => String(route.params.slug || ''))
const { requestBase, publicBase } = usePublicApiConfig()
const {
  data: category,
  status,
  error,
  refresh,
} = await useAsyncData(
  () => 'category-profile:' + slug.value,
  (_app, { signal }) =>
    fetchPublicCategory(slug.value, requestBase, publicBase, signal),
)
const missing = computed(() => error.value?.statusCode === 404)
const event = useRequestEvent()
const redirected = missing.value && (await redirectMissingPage())
if (event && error.value && !redirected)
  setResponseStatus(event, missing.value ? 404 : 503)
useSeoMeta({
  title: () =>
    !category.value
      ? `${missing.value ? 'Категория не найдена' : 'Категория'} — AgatCeramic`
      : undefined,
  robots: () => (error.value || !category.value ? 'noindex,follow' : undefined),
})
</script>

<template>
  <CatalogPageBody
    v-if="category && !error && status === 'success'"
    :category="category"
  />
  <PageError
    v-else-if="error"
    :status="missing ? 404 : 503"
    :title="missing ? 'Категория не найдена' : 'Не удалось загрузить категорию'"
    :retry="!missing"
    :retrying="status === 'pending'"
    @retry="refresh()"
  />
  <template v-else>
    <PageIntro title="Категория" slug="category" />
    <section class="section">
      <div class="container">
        <PageState
          title="Категория"
          message="Загружаем информацию о категории…"
          loading
        />
      </div>
    </section>
  </template>
</template>
