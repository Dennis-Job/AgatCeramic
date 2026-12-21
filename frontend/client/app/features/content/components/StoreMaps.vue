<script setup lang="ts">
import UiButton from '~/components/ui/UiButton.vue'
import type { StoreMapEmbeds } from '~/types/contentPage'
import { safeLink } from '~/utils/siteUrls'

const props = defineProps<{ storeName: string; embeds: StoreMapEmbeds }>()

const providers = [
  { id: 'yandex', label: 'Яндекс Карты' },
  { id: 'two_gis', label: '2ГИС' },
  { id: 'google', label: 'Google Maps' },
] as const

type Provider = (typeof providers)[number]['id']
const selected = ref<Provider | null>(null)
const maps = computed(() =>
  providers.flatMap((provider) => {
    const url = safeLink(props.embeds[provider.id])
    return url && /^https:\/\//i.test(url) ? [{ ...provider, url }] : []
  }),
)
const activeMap = computed(() =>
  maps.value.find((map) => map.id === selected.value),
)

function toggleMap(provider: Provider) {
  selected.value = selected.value === provider ? null : provider
}
</script>

<template>
  <div v-if="maps.length" class="store-maps">
    <div
      class="store-map-options"
      role="group"
      :aria-label="`Карты магазина «${storeName}»`"
    >
      <UiButton
        v-for="map in maps"
        :key="map.id"
        size="small"
        :variant="activeMap?.id === map.id ? 'dark' : 'outline'"
        :aria-pressed="activeMap?.id === map.id"
        @click="toggleMap(map.id)"
      >
        {{ map.label }}
      </UiButton>
    </div>
    <iframe
      v-if="activeMap"
      :key="activeMap.id"
      :src="activeMap.url"
      :title="`${activeMap.label} — ${storeName}`"
      class="store-map-frame"
      sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      referrerpolicy="strict-origin-when-cross-origin"
      allowfullscreen
    />
  </div>
</template>

<style scoped>
.store-maps {
  margin-top: 24px;
}
.store-map-options {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.store-map-frame {
  display: block;
  width: 100%;
  height: 320px;
  margin-top: 16px;
  border: 0;
  background: var(--color-bg);
}
</style>
