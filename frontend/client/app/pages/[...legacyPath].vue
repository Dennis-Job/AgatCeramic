<script setup lang="ts">
definePageMeta({ key: (route) => route.path })

const route = useRoute()
const { path } = route
const router = useRouter()
const redirected = await redirectMissingPage()
const current = import.meta.client ? router.currentRoute.value : route
if (!redirected && current.path === path) {
  showError({
    statusCode: 404,
    statusMessage: `Page not found: ${current.fullPath}`,
    data: { path: current.fullPath },
  })
}
</script>

<template>
  <div />
</template>
