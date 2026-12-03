<script setup lang="ts">
import { computed, useTemplateRef, watchPostEffect } from 'vue'
import AuthLayout from '../layouts/AuthLayout.vue'
import UiButton from '../components/ui/UiButton.vue'
import UiCard from '../components/ui/UiCard.vue'

const props = withDefaults(
  defineProps<{
    status: number | null
    retry?: boolean
    destination?: 'dashboard' | 'login' | null
    documentNavigation?: boolean
  }>(),
  { destination: 'dashboard' },
)
defineEmits<{ retry: [] }>()

const statusMessages: Partial<Record<number, [string, string]>> = {
  400: [
    'Некорректный запрос',
    'Проверьте адрес страницы и попробуйте ещё раз.',
  ],
  403: [
    'Доступ ограничен',
    'Если вам нужен доступ, обратитесь к администратору.',
  ],
  404: [
    'Страница не найдена',
    'Возможно, адрес изменился или в нём есть опечатка.',
  ],
  419: ['Сеанс завершён', 'Обновите страницу, чтобы восстановить сеанс.'],
  429: ['Слишком много запросов', 'Подождите немного и попробуйте ещё раз.'],
  500: ['Ошибка сервера', 'Попробуйте загрузить страницу ещё раз.'],
  502: ['Сервер не отвечает', 'Попробуйте загрузить страницу чуть позже.'],
  503: [
    'Админ-панель временно недоступна',
    'Попробуйте вернуться через несколько минут.',
  ],
  504: ['Сервер не ответил вовремя', 'Попробуйте загрузить страницу ещё раз.'],
}
const content = computed(() => {
  const { status } = props
  const fallback = [
    'Не удалось загрузить страницу',
    'Попробуйте загрузить страницу ещё раз.',
  ]
  return status === null ? fallback : (statusMessages[status] ?? fallback)
})
const heading = useTemplateRef('heading')

watchPostEffect(() => {
  document.title = `${content.value[0]} | AgatCeramic`
  heading.value?.focus()
})
</script>

<template>
  <AuthLayout>
    <UiCard
      surface="white"
      :padded="false"
      class="admin-panel--elevated w-full max-w-md p-6 sm:p-8"
      aria-labelledby="page-error-title"
    >
      <p class="text-sm font-semibold text-primary-500">AgatCeramic</p>
      <p v-if="status" class="mt-6 text-sm font-semibold text-primary-500">
        Ошибка {{ status }}
      </p>
      <h1
        id="page-error-title"
        ref="heading"
        tabindex="-1"
        class="mt-3 text-2xl leading-tight font-bold text-gray-900 outline-none"
      >
        {{ content[0] }}
      </h1>
      <p class="mt-3 text-sm leading-6 text-gray-500">{{ content[1] }}</p>
      <div class="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
        <UiButton v-if="retry" type="button" @click="$emit('retry')">
          Повторить загрузку
        </UiButton>
        <RouterLink
          v-if="destination"
          v-slot="{ href, navigate }"
          :to="{ name: destination }"
          custom
        >
          <a
            :href="href"
            class="admin-focus inline-flex min-h-9 items-center rounded text-sm font-semibold text-primary-500 hover:underline"
            @click="!documentNavigation && navigate($event)"
          >
            {{ destination === 'login' ? 'На страницу входа' : 'На главную' }}
          </a>
        </RouterLink>
      </div>
    </UiCard>
  </AuthLayout>
</template>
