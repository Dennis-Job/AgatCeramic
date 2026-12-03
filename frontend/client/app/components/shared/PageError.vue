<script setup lang="ts">
import UiButton from '~/components/ui/UiButton.vue'
import { pageError } from '~/utils/pageError'

const props = defineProps<{
  status: number
  title?: string
  message?: string
  retry?: boolean
  retrying?: boolean
  documentNavigation?: boolean
  catalogUnavailable?: boolean
}>()
defineEmits<{ retry: [] }>()

const copy = computed(() => pageError(props.status))
</script>

<template>
  <section class="page-error container">
    <div class="page-error__body">
      <div role="alert">
        <p class="page-error__code eyebrow">Ошибка {{ status }}</p>
        <h1>{{ title ?? copy.title }}</h1>
        <p class="page-error__message">{{ message ?? copy.message }}</p>
      </div>
      <div class="page-error__actions">
        <UiButton v-if="retry" :disabled="retrying" @click="$emit('retry')">
          {{ retrying ? 'Загружаем…' : 'Повторить загрузку' }}
        </UiButton>
        <UiButton
          v-if="!catalogUnavailable"
          :to="documentNavigation ? undefined : '/catalog'"
          :href="documentNavigation ? '/catalog' : undefined"
          :variant="retry ? 'outline' : 'dark'"
          arrow
        >
          Перейти в каталог
        </UiButton>
        <UiButton
          v-if="!retry || catalogUnavailable"
          :to="documentNavigation ? undefined : '/'"
          :href="documentNavigation ? '/' : undefined"
          variant="outline"
        >
          На главную
        </UiButton>
      </div>
    </div>
    <img
      class="page-error__image"
      src="/images/home/category-porcelain.webp"
      width="880"
      height="1100"
      alt=""
    />
  </section>
</template>

<style scoped>
.page-error {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  gap: clamp(36px, 7vw, 104px);
  padding-block: clamp(48px, 6vw, 96px);
}
.page-error__body {
  overflow-wrap: anywhere;
}
.page-error__code {
  margin: 0 0 20px;
}
h1 {
  margin: 0;
  font-size: clamp(32px, 4vw, 56px);
  font-weight: 500;
  line-height: 1.1;
}
.page-error__message {
  max-width: 40ch;
  margin: 20px 0 0;
  color: var(--color-muted);
  line-height: 1.7;
}
.page-error__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 28px;
}
.page-error__image {
  width: 100%;
  height: auto;
  aspect-ratio: 1.16;
  object-fit: cover;
  object-position: center 45%;
  background: var(--color-beige);
}
@media (max-width: 760px) {
  .page-error {
    grid-template-columns: minmax(0, 1fr);
  }
  .page-error__image {
    aspect-ratio: 1.65;
  }
}
@media (max-width: 420px) {
  .page-error__actions {
    flex-direction: column;
  }
}
</style>
