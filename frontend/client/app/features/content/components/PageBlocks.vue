<script setup lang="ts">
import type { ContentBlock } from '~/types/contentPage'
import UiFormattedText from '~/components/ui/UiFormattedText.vue'
import HomeHero from '~/features/home/components/HomeHero.vue'
import HomeMarquee from '~/features/home/components/HomeMarquee.vue'
import HomeCategories from '~/features/home/components/HomeCategories.vue'
import HomeMaterialShowcase from '~/features/home/components/HomeMaterialShowcase.vue'
import HomePromo from '~/features/home/components/HomePromo.vue'
import HomeAbout from '~/features/home/components/HomeAbout.vue'
import HomeGuide from '~/features/home/components/HomeGuide.vue'
import StoreContacts from './StoreContacts.vue'
import MiniCatalog from './MiniCatalog.vue'
import AccordionBlock from './AccordionBlock.vue'

const props = defineProps<{
  blocks: ContentBlock[]
  title: string
  description?: string
  heroHeadingTag?: 'h1' | 'h2'
  fillFirstScreen?: boolean
}>()
const slots = defineSlots<{ marquee?: () => unknown }>()
const blocks = computed(() =>
  props.blocks.filter((block) => {
    if (!block.enabled) return false
    switch (block.type) {
      case 'marquee':
        return Boolean(slots.marquee) || block.data.topics.length > 0
      case 'categories':
      case 'materials':
      case 'guide':
        return block.data.items.length > 0
      case 'catalog':
        return block.data.tabs.length > 0
      default:
        return true
    }
  }),
)
</script>

<template>
  <template v-for="(block, index) in blocks" :key="block.id">
    <HomeHero
      v-if="block.type === 'hero'"
      :slides="block.data.slides"
      :empty-title="title"
      :empty-description="description || ''"
      :heading-tag="heroHeadingTag"
      :leading="index === 0 && heroHeadingTag !== 'h2'"
      :fill-first-screen="fillFirstScreen && index === 0"
    />
    <slot v-else-if="block.type === 'marquee'" name="marquee">
      <HomeMarquee :topics="block.data.topics" />
    </slot>
    <HomeCategories
      v-else-if="block.type === 'categories'"
      :content="block.data"
    />
    <HomeMaterialShowcase
      v-else-if="block.type === 'materials'"
      :content="block.data"
    />
    <HomePromo v-else-if="block.type === 'promo'" :content="block.data" />
    <HomeAbout v-else-if="block.type === 'about'" :content="block.data" />
    <HomeGuide v-else-if="block.type === 'guide'" :content="block.data" />
    <section v-else-if="block.type === 'text'" class="section">
      <div class="container text-block">
        <h2 v-if="block.data.title">{{ block.data.title }}</h2>
        <UiFormattedText
          v-if="block.data.content?.type === 'doc'"
          class="text-block__content"
          :content="block.data.content"
        />
        <p v-else-if="block.data.body">{{ block.data.body }}</p>
      </div>
    </section>
    <AccordionBlock
      v-else-if="block.type === 'accordion'"
      :content="block.data"
    />
    <StoreContacts
      v-else-if="block.type === 'stores'"
      :title="block.data.title"
    />
    <MiniCatalog v-else-if="block.type === 'catalog'" :content="block.data" />
  </template>
</template>

<style scoped>
.text-block {
  max-width: 880px;
  overflow-wrap: anywhere;
}
.text-block__content {
  color: var(--color-muted);
}
h2 {
  margin: 0 0 28px;
  font-size: clamp(28px, 3vw, 40px);
  font-weight: 500;
  line-height: 1.2;
}
p {
  margin: 0;
  color: var(--color-muted);
  font-size: 15px;
  line-height: 1.9;
  white-space: pre-line;
}
</style>
