<script setup lang="ts">
import { nextTick, useId, useTemplateRef } from 'vue'
import type { PaginationMeta } from '../../services/pagination'
import UiAlert from '../ui/UiAlert.vue'
import UiButton from '../ui/UiButton.vue'
import UiPagination from '../ui/UiPagination.vue'

const props = defineProps<{
  title: string
  paginationLabel: string
  meta: PaginationMeta | null
  loading: boolean
  error: string
  disabled?: boolean
  notice?: { title: string; text: string } | null
  changePage: (page: number) => Promise<void>
  retryPage: () => Promise<unknown>
}>()
const titleId = useId()
const heading = useTemplateRef<HTMLHeadingElement>('heading')

async function loadWithFocus(load: () => Promise<unknown>): Promise<void> {
  const anchor = heading.value
  const trigger = document.activeElement
  if (
    !anchor ||
    !(trigger instanceof HTMLButtonElement) ||
    !anchor.parentElement?.contains(trigger)
  ) {
    await load()
    return
  }

  // The initiating button is disabled or removed during the request.
  anchor.focus({ preventScroll: true })
  await load()
  await nextTick()
  if (document.activeElement !== anchor) return

  const target =
    trigger.isConnected && !trigger.disabled
      ? trigger
      : anchor.parentElement?.querySelector<HTMLButtonElement>(
          'nav button:not(:disabled)',
        )
  target?.focus({ preventScroll: true })
}
</script>

<template>
  <section :aria-labelledby="titleId">
    <h3
      :id="titleId"
      ref="heading"
      class="admin-focus text-sm font-semibold text-gray-500"
      tabindex="-1"
    >
      {{ title }}
    </h3>
    <UiPagination
      v-if="meta && meta.last_page > 1"
      :aria-label="paginationLabel"
      :meta="meta"
      :loading="loading || disabled"
      @change="loadWithFocus(() => props.changePage($event))"
    />
    <p v-if="loading" class="mt-3 text-sm text-gray-500" role="status">
      Загрузка страницы…
    </p>
    <div v-if="error" class="mt-3 space-y-2">
      <UiAlert>{{ error }}</UiAlert>
      <UiButton
        size="sm"
        variant="secondary"
        :disabled="disabled"
        @click="loadWithFocus(props.retryPage)"
        >Повторить загрузку страницы</UiButton
      >
    </div>
    <div :aria-busy="loading">
      <slot />
    </div>
    <p class="sr-only" role="status">{{ notice?.title }}</p>
    <div
      v-if="notice"
      class="admin-panel--inset mt-3 p-3 text-sm text-gray-500"
    >
      <strong aria-hidden="true">{{ notice.title }}</strong>
      <p class="mt-1 whitespace-pre-line break-words">{{ notice.text }}</p>
    </div>
    <slot name="footer" />
  </section>
</template>
