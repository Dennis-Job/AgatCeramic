<script setup lang="ts">
defineProps<{ showEditor: boolean; editorTitleId: string }>()
</script>

<template>
  <div class="seo-split lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(0,7fr)]">
    <div
      class="min-w-0 py-4 lg:sticky lg:top-[var(--admin-shell-height)] lg:block lg:max-h-[calc(100dvh-var(--admin-shell-height))] lg:self-start lg:overflow-y-auto lg:pr-4"
      :class="{ hidden: showEditor }"
    >
      <slot name="list" />
    </div>
    <section
      class="min-w-0 py-4 lg:block lg:border-l lg:border-gray-200 lg:pl-5"
      :class="{ hidden: !showEditor }"
      :aria-labelledby="editorTitleId"
    >
      <slot />
    </section>
  </div>
</template>

<style scoped>
.seo-split :deep(.seo-record-current) {
  background: var(--admin-color-primary-50);
  border-color: var(--admin-color-primary-200);
  color: var(--admin-color-gray-600);
}
</style>
