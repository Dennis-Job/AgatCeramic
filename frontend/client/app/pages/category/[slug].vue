<script setup lang="ts">
import { setResponseStatus } from 'h3'
import PageIntro from '~/components/shared/PageIntro.vue'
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
  <template v-else>
    <PageIntro title="Категория" slug="category" />
    <section class="section">
      <div class="container">
        <PageState
          v-if="error"
          :title="
            missing ? 'Категория не найдена' : 'Не удалось загрузить категорию'
          "
          :message="
            missing
              ? 'Возможно, категория недоступна или адрес изменился.'
              : 'Попробуйте загрузить страницу ещё раз.'
          "
          :error="!missing"
          @retry="refresh()"
        />
        <PageState
          v-else
          title="Категория"
          message="Загружаем информацию о категории…"
          loading
        />
        <NuxtLink v-if="missing" to="/catalog">Весь каталог</NuxtLink>
      </div>
    </section>
  </template>
</template>
