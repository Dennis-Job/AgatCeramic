<script setup lang="ts">
import { Pause, Play } from '@lucide/vue'
import UiIconButton from '~/components/ui/UiIconButton.vue'
import { fetchBrandLogoLinks } from '~/features/brands/services/brands'

const { requestBase, publicBase } = usePublicApiConfig()
const { data } = useAsyncData(
  'home-brand-carousel',
  (_nuxtApp, { signal }) =>
    fetchBrandLogoLinks(requestBase, publicBase, signal),
  { lazy: true },
)

const failedImages = ref(new Set<number>())
const brands = computed(() =>
  (data.value ?? []).filter(({ id }) => !failedImages.value.has(id)),
)

const viewport = useTemplateRef<HTMLElement>('viewport')
const viewportId = useId()
const reducedMotion = ref(false)
const paused = ref(false)
const hovered = ref(false)
const focused = ref(false)
const touching = ref(false)
const visible = ref(false)
const cycleWidth = ref(0)
const copies = ref(1)
const manual = computed(() => reducedMotion.value || paused.value)
const playing = computed(
  () =>
    visible.value &&
    !manual.value &&
    !hovered.value &&
    !focused.value &&
    !touching.value,
)

onMounted(() => {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
  const syncMotion = () => {
    reducedMotion.value = preference.matches
  }
  syncMotion()
  preference.addEventListener('change', syncMotion)
  onBeforeUnmount(() => preference.removeEventListener('change', syncMotion))
})

watchPostEffect((cleanup) => {
  const element = viewport.value
  const cycle = element?.firstElementChild
  if (!element || !cycle) return

  const resize = new ResizeObserver(() => {
    const width = cycle.getBoundingClientRect().width
    cycleWidth.value = width
    // At the end of one cycle, the remaining copies still fill the viewport.
    copies.value = width ? Math.ceil(element.clientWidth / width) + 1 : 1
  })
  resize.observe(element)
  resize.observe(cycle)

  const intersection = new IntersectionObserver(([entry]) => {
    visible.value = entry?.isIntersecting ?? false
  })
  intersection.observe(element)
  cleanup(() => {
    resize.disconnect()
    intersection.disconnect()
    visible.value = false
  })
})

watchPostEffect((cleanup) => {
  const element = viewport.value
  const width = cycleWidth.value
  if (!element || !width || !playing.value) return

  let position = element.scrollLeft % width
  let previousTime: number | undefined
  let frame: number
  const advance = (time: number) => {
    if (previousTime !== undefined) {
      position = (position + Math.min(time - previousTime, 64) * 0.036) % width
    }
    element.scrollLeft = position
    previousTime = time
    frame = requestAnimationFrame(advance)
  }
  frame = requestAnimationFrame(advance)
  cleanup(() => cancelAnimationFrame(frame))
})
</script>

<template>
  <nav v-if="brands.length" class="brand-carousel" aria-label="Бренды">
    <div
      :id="viewportId"
      ref="viewport"
      class="brand-carousel__viewport"
      :class="{ 'brand-carousel__viewport--manual': manual }"
      @mouseenter="hovered = true"
      @mouseleave="hovered = false"
      @focusin="focused = true"
      @focusout="focused = false"
      @touchstart.passive="touching = true"
      @touchend.passive="touching = $event.touches.length > 0"
      @touchcancel.passive="touching = false"
    >
      <ul
        v-for="copy in manual ? 1 : copies"
        :key="copy"
        class="brand-carousel__cycle"
        :aria-hidden="copy > 1 || undefined"
      >
        <li v-for="brand in brands" :key="brand.id">
          <NuxtLink
            :to="brand.to"
            :tabindex="copy > 1 ? -1 : undefined"
            :prefetch="false"
            class="brand-carousel__link"
          >
            <img
              :src="brand.logoUrl"
              :alt="brand.name"
              width="112"
              height="48"
              loading="lazy"
              decoding="async"
              @error="failedImages.add(brand.id)"
            />
          </NuxtLink>
        </li>
      </ul>
    </div>
    <div class="brand-carousel__controls">
      <UiIconButton
        :label="
          paused
            ? 'Запустить прокрутку брендов'
            : 'Приостановить прокрутку брендов'
        "
        :controls="viewportId"
        @click="paused = !paused"
      >
        <Play v-if="paused" :size="16" aria-hidden="true" />
        <Pause v-else :size="16" aria-hidden="true" />
      </UiIconButton>
    </div>
  </nav>
</template>

<style scoped>
.brand-carousel {
  display: flex;
  align-items: center;
  border-block: 1px solid var(--color-line);
  background: var(--color-bg-soft);
}
.brand-carousel__viewport {
  display: flex;
  min-width: 0;
  flex: 1;
  overflow: auto hidden;
  scrollbar-width: none;
}
.brand-carousel__viewport--manual {
  scrollbar-width: thin;
}
.brand-carousel__cycle {
  display: flex;
  flex: none;
  margin: 0;
  padding: 0;
  list-style: none;
}
.brand-carousel__link {
  display: grid;
  width: 144px;
  min-height: 72px;
  place-items: center;
}
.brand-carousel__link:hover {
  background: var(--color-beige);
}
.brand-carousel__link:focus-visible {
  outline-offset: -4px;
}
.brand-carousel__link img {
  width: 112px;
  height: 48px;
  object-fit: contain;
  filter: grayscale(1);
  transition: filter 0.3s;
}
.brand-carousel__link:focus-visible img {
  filter: none;
}
@media (hover: hover) {
  .brand-carousel__link:hover img {
    filter: none;
  }
}
.brand-carousel__controls {
  padding-inline: 8px;
}
@media (prefers-reduced-motion: reduce) {
  .brand-carousel__viewport {
    scrollbar-width: thin;
  }
  .brand-carousel__controls {
    display: none;
  }
}
</style>
