<script setup lang="ts">
import StorefrontHeader from '~/features/callback/components/StorefrontHeader.vue'
import SiteFooter from '~/components/shared/SiteFooter.vue'
import { prefetchSellerContacts } from '~/composables/useSellerContacts'

prefetchSellerContacts()
const { data: appearance } = await useSiteAppearance()
</script>

<template>
  <StorefrontHeader
    :content="appearance?.header"
    :social-links="appearance?.footer.socialLinks"
  />
  <main>
    <slot />
  </main>
  <SiteFooter
    :content="appearance?.footer"
    :logo-url="appearance?.header.logoUrl"
    :logo-alt="appearance?.header.logoAlt"
  />
</template>
