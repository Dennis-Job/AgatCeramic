<script setup lang="ts">
import UiLoadingStatus from '~/components/ui/UiLoadingStatus.vue'
import CartHost from '~/features/cart/components/CartHost.vue'

const { pending: openingCatalog } = useCatalogOpening()
</script>

<template>
  <NuxtRouteAnnouncer />
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
  <UiLoadingStatus
    :message="openingCatalog ? 'Загружаем товары…' : ''"
    floating
  />
  <UiSuccessNotification />
  <CartHost />
</template>
