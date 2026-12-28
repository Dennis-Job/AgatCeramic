<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { Plus } from '@lucide/vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiLoadingState from '../../../components/ui/UiLoadingState.vue'
import UiNotification from '../../../components/ui/UiNotification.vue'
import UiPagination from '../../../components/ui/UiPagination.vue'
import type { PaginationMeta } from '../../../services/pagination'
import type { ContentPage } from '../types/page.types'

const props = defineProps<{
  items: ContentPage[]
  pagination: PaginationMeta | null
  loading: boolean
  error: string
  busy: boolean
  pending: boolean
  fetchedPage: ContentPage | null
  selectedId: number | null
  isHomeSelected: boolean
}>()
const emit = defineEmits<{ create: []; load: [page?: number] }>()
const route = useRoute()
const contentPages = computed(() =>
  props.items.filter((page) => page.slug !== 'home'),
)
</script>

<template>
  <section class="min-w-0" aria-labelledby="site-pages-title">
    <header class="mb-4">
      <div class="flex items-center justify-between gap-2">
        <h2 id="site-pages-title" class="font-semibold text-gray-500">
          Страницы сайта
        </h2>
        <UiButton
          size="sm"
          variant="secondary"
          aria-label="Добавить страницу"
          :disabled="busy || pending"
          @click="emit('create')"
          ><Plus :size="17" aria-hidden="true"
        /></UiButton>
      </div>
    </header>
    <nav class="space-y-1" aria-label="Выбор страницы сайта">
      <RouterLink
        :to="{
          path: '/content',
          query: { ...route.query, page: 'home' },
        }"
        class="block rounded-lg px-3 py-2 text-sm font-medium hover:bg-gray-50 admin-focus"
        :class="
          isHomeSelected ? 'bg-primary-50 text-primary-500' : 'text-gray-500'
        "
        :aria-current="isHomeSelected ? 'page' : undefined"
        >Главная
        <span class="block text-xs font-normal text-gray-500"
          >/</span
        ></RouterLink
      >
      <UiLoadingState v-if="loading" label="Загрузка страниц…" />
      <template v-else>
        <RouterLink
          v-if="
            fetchedPage && !items.some((page) => page.id === fetchedPage?.id)
          "
          :to="{
            path: '/content',
            query: { ...route.query, page: String(fetchedPage.id) },
          }"
          class="block min-w-0 break-words rounded-lg bg-primary-50 px-3 py-2 text-sm text-primary-500 admin-focus"
          aria-current="page"
          >{{ fetchedPage.title
          }}<span class="block break-all text-xs text-gray-500"
            >/{{ fetchedPage.slug }}</span
          ></RouterLink
        >
        <RouterLink
          v-for="page in contentPages"
          :key="page.id"
          :to="{
            path: '/content',
            query: { ...route.query, page: String(page.id) },
          }"
          class="block min-w-0 rounded-lg px-3 py-2 text-sm hover:bg-gray-50 admin-focus"
          :class="
            selectedId === page.id
              ? 'bg-primary-50 text-primary-500'
              : 'text-gray-500'
          "
          :aria-current="selectedId === page.id ? 'page' : undefined"
          ><span class="block break-words font-medium">{{ page.title }}</span
          ><span class="block break-all text-xs text-gray-500"
            >/{{ page.slug }} ·
            {{ page.is_published ? 'Опубликована' : 'Черновик' }}
            {{ page.has_unpublished_changes ? ' · Есть изменения' : '' }}</span
          ></RouterLink
        >
        <p
          v-if="!items.length && !error && pagination?.total === 0"
          class="px-3 py-2 text-sm text-gray-500"
          role="status"
        >
          Страниц пока нет.
        </p>
      </template>
    </nav>
    <UiNotification v-if="error">{{ error }}</UiNotification>
    <UiButton
      v-if="error"
      class="mt-2"
      size="sm"
      variant="secondary"
      :disabled="pending"
      @click="emit('load')"
      >Повторить загрузку</UiButton
    >
    <UiPagination
      v-if="pagination"
      :meta="pagination"
      :loading="loading || pending"
      @change="emit('load', $event)"
    />
  </section>
</template>
