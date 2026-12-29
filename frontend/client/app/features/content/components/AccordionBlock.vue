<script setup lang="ts">
import { Minus, Plus } from '@lucide/vue'
import UiFormattedText from '~/components/ui/UiFormattedText.vue'
import type { ContentBlockData } from '~/types/contentPage'

defineProps<{ content: ContentBlockData['accordion'] }>()
const titleId = useId()
const enhanced = ref(false)
const pendingClosures = new Map<HTMLDetailsElement, number>()

onMounted(() => {
  enhanced.value = true
})

onBeforeUnmount(() => {
  for (const timeout of pendingClosures.values()) window.clearTimeout(timeout)
})

function setPanelInert(details: HTMLDetailsElement, inert: boolean) {
  window.clearTimeout(pendingClosures.get(details))
  pendingClosures.delete(details)

  const panel = details.lastElementChild as HTMLElement
  if (inert && panel.contains(document.activeElement)) {
    details.querySelector('summary')?.focus({ preventScroll: true })
  }
  panel.inert = inert
  return panel
}

function prepareToggle(event: MouseEvent) {
  // The native toggle event is queued. A quick Tab must skip the closing panel immediately.
  const summary = event.currentTarget as HTMLElement
  const details = summary.parentElement as HTMLDetailsElement
  setPanelInert(details, details.open)
}

function syncPanel(event: Event) {
  const details = event.currentTarget as HTMLDetailsElement
  const panel = setPanelInert(details, !details.open)
  if (details.open) return

  // The native details pseudo-element does not expose transition events to the host.
  const duration = getComputedStyle(
    details,
    '::details-content',
  ).transitionDuration
  const milliseconds = Math.max(
    0,
    ...duration.split(',').map((value) => {
      const time = value.trim()
      return (parseFloat(time) || 0) * (time.endsWith('ms') ? 1 : 1000)
    }),
  )
  if (!milliseconds) {
    panel.inert = false
    return
  }
  pendingClosures.set(
    details,
    window.setTimeout(() => {
      panel.inert = false
      pendingClosures.delete(details)
    }, milliseconds),
  )
}
</script>

<template>
  <section
    class="section"
    :aria-labelledby="content.title ? titleId : undefined"
  >
    <div
      class="container accordion"
      :class="{ 'accordion--enhanced': enhanced }"
    >
      <h2 v-if="content.title" :id="titleId">{{ content.title }}</h2>
      <details v-for="item in content.items" :key="item.id" @toggle="syncPanel">
        <summary @click="prepareToggle">
          <span>{{ item.title }}</span>
          <Plus class="accordion__closed" :size="20" aria-hidden="true" />
          <Minus class="accordion__open" :size="20" aria-hidden="true" />
        </summary>
        <div class="accordion__panel">
          <UiFormattedText class="accordion__content" :content="item.content" />
        </div>
      </details>
    </div>
  </section>
</template>

<style scoped>
.accordion {
  max-width: 880px;
  overflow-wrap: anywhere;
}

h2 {
  margin: 0 0 28px;
  font-size: clamp(28px, 3vw, 40px);
  font-weight: 500;
  line-height: 1.2;
}

details {
  border-bottom: 1px solid var(--color-line);
}

details:first-of-type {
  border-top: 1px solid var(--color-line);
}

summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 18px 0;
  cursor: pointer;
  font-size: clamp(16px, 2vw, 20px);
  font-weight: 500;
  line-height: 1.4;
  list-style: none;
}

summary::-webkit-details-marker {
  display: none;
}

summary:hover {
  color: var(--color-ink-soft);
}

summary svg {
  flex: 0 0 auto;
}

.accordion__open,
details[open] .accordion__closed {
  display: none;
}

details[open] .accordion__open {
  display: block;
}

.accordion__content {
  padding-bottom: 20px;
  color: var(--color-muted);
}

@media (prefers-reduced-motion: no-preference) {
  @supports selector(::details-content) and
    (transition-behavior: allow-discrete) {
    .accordion--enhanced details::details-content {
      display: grid;
      grid-template-rows: 0fr;
      overflow: clip;
      overflow-clip-margin: 5px;
      transition:
        grid-template-rows var(--motion-disclosure-duration) var(--ease-out),
        content-visibility var(--motion-disclosure-duration) allow-discrete;
    }

    .accordion--enhanced details[open]::details-content {
      grid-template-rows: 1fr;
    }

    .accordion__panel {
      min-block-size: 0;
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .accordion--enhanced details::details-content {
    transition: none;
  }
}
</style>
