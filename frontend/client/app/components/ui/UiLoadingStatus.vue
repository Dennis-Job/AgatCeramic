<script setup lang="ts">
defineProps<{ message: string; floating?: boolean; silent?: boolean }>()
</script>

<template>
  <div
    class="loading-status"
    :class="{ 'loading-status--floating': floating }"
    :role="silent ? undefined : 'status'"
  >
    <p v-if="message" class="loading-status__message">
      <span class="loading-status__spinner" aria-hidden="true" />
      {{ message }}
    </p>
  </div>
</template>

<style scoped>
.loading-status {
  display: grid;
  justify-items: center;
}
.loading-status--floating {
  position: fixed;
  inset-inline: 20px;
  bottom: calc(20px + env(safe-area-inset-bottom, 0px));
  z-index: 45;
  pointer-events: none;
}
.loading-status__message {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  padding: 10px 16px;
  border: 1px solid var(--color-line);
  background: var(--color-bg-soft);
  color: var(--color-ink);
  font-size: 13px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.loading-status__spinner {
  flex: none;
  width: 16px;
  height: 16px;
  border: 2px solid currentColor;
  border-inline-end-color: transparent;
  border-radius: 50%;
  animation: loading-status-spin 800ms linear infinite;
}
@keyframes loading-status-spin {
  to {
    transform: rotate(1turn);
  }
}
@media (prefers-reduced-motion: reduce) {
  .loading-status__spinner {
    animation: none;
  }
}
</style>
