<script setup lang="ts">
import type { NuxtError } from '#app'
import PageError from '~/components/shared/PageError.vue'
import UiWordmark from '~/components/ui/UiWordmark.vue'
import { pageError } from '~/utils/pageError'

const props = defineProps<{ error: NuxtError }>()
const status = computed(
  () => props.error.status ?? props.error.statusCode ?? 500,
)
const copy = computed(() => pageError(status.value))

useSeoMeta({
  title: () => `${copy.value.title} — AgatCeramic`,
  robots: 'noindex,follow',
})

function retry() {
  window.location.reload()
}
</script>

<template>
  <header class="error-header">
    <div class="container">
      <a href="/" class="error-header__logo" aria-label="AgatCeramic — главная">
        <UiWordmark />
      </a>
    </div>
  </header>
  <main>
    <PageError
      :status="status"
      :retry="copy.retry"
      document-navigation
      @retry="retry"
    />
  </main>
</template>

<style scoped>
.error-header {
  border-bottom: 1px solid var(--color-line);
}
.error-header__logo {
  display: inline-flex;
  min-height: 64px;
  align-items: center;
  font-size: 15px;
  letter-spacing: 0.18em;
}
</style>
