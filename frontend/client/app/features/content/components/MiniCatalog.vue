<script setup lang="ts">
import SectionHeading from '~/components/shared/SectionHeading.vue'
import UiTabs from '~/components/ui/UiTabs.vue'
import ProductCardList from '~/features/product/components/ProductCardList.vue'
import type { ContentBlockData } from '~/types/contentPage'

const props = defineProps<{ content: ContentBlockData['catalog'] }>()
const titleId = useId()
const tabs = computed(() =>
  props.content.tabs.map((tab) => ({ id: tab.id, label: tab.title })),
)
</script>

<template>
  <section class="section" :aria-labelledby="titleId">
    <div class="container">
      <SectionHeading
        :title-id="titleId"
        :title="content.title"
        :description="content.description"
      />
      <UiTabs :label="content.title" :tabs="tabs">
        <template v-for="tab in content.tabs" #[tab.id] :key="tab.id">
          <ProductCardList :products="tab.items" :show-stock="false" />
        </template>
      </UiTabs>
    </div>
  </section>
</template>
