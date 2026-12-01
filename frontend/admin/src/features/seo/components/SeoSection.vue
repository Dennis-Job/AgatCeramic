<script setup lang="ts">
import { nextTick } from 'vue'
import { isNavigationFailure, useRoute, useRouter } from 'vue-router'
import AdminWorkspace from '../../../components/shared/AdminWorkspace.vue'
import PageHeader from '../../../components/shared/PageHeader.vue'
import UiTabs from '../../../components/ui/UiTabs.vue'
import { entityTypes } from '../composables/useSeoWorkspace'
import type { SeoEntityType } from '../types/seo.types'

const props = defineProps<{ active: SeoEntityType | 'redirects' }>()
const sections = [...entityTypes, { value: 'redirects', label: 'Редирект' }]
const route = useRoute()
const router = useRouter()

async function selectSection(value: string) {
  if (value === props.active) return
  const crossesWorkspace = value === 'redirects' || props.active === 'redirects'
  const location =
    value === 'redirects'
      ? { name: 'seo-redirects' }
      : {
          name: 'seo',
          query: {
            ...route.query,
            type: value === 'product' ? undefined : value,
          },
        }
  const result = crossesWorkspace
    ? await router.push(location)
    : await router.replace(location)
  await nextTick()
  const selected = isNavigationFailure(result) ? props.active : value
  document.getElementById(`seo-entities-${selected}`)?.focus()
}
</script>

<template>
  <AdminWorkspace mode="list">
    <template #intro><PageHeader class="mb-4" title="SEO" /></template>
    <div class="admin-container">
      <UiTabs
        id="seo-entities"
        :items="sections"
        label="Разделы SEO"
        :model-value="active"
        @update:model-value="selectSection"
      />
      <div
        v-for="section in sections"
        :id="`seo-entities-${section.value}-panel`"
        :key="section.value"
        :aria-labelledby="`seo-entities-${section.value}`"
        :hidden="section.value !== active"
        role="tabpanel"
        tabindex="0"
      >
        <slot v-if="section.value === active" />
      </div>
    </div>
  </AdminWorkspace>
</template>
