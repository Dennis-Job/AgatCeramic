<script setup lang="ts">
import { computed, onErrorCaptured, ref } from 'vue'
import { START_LOCATION, useRouter } from 'vue-router'
import { useAuthStore } from './stores/auth'
import AdminLayout from './layouts/AdminLayout.vue'
import AuthLayout from './layouts/AuthLayout.vue'
import UiAlert from './components/ui/UiAlert.vue'
import UiButton from './components/ui/UiButton.vue'
import UiDialog from './components/ui/UiDialog.vue'
import UiNotificationHost from './components/ui/UiNotificationHost.vue'
import PageErrorView from './views/PageErrorView.vue'
import { failedRoute } from './router'

const auth = useAuthStore()
const router = useRouter()
const importSessionKey = computed(
  () => `${auth.user?.id}:${auth.user?.permissions?.join(',')}`,
)
const hasActiveRoute = computed(
  () => router.currentRoute.value !== START_LOCATION,
)
const hasRuntimeError = ref(false)
const fullPageError = computed(() =>
  hasRuntimeError.value
    ? { status: 500, session: false }
    : failedRoute.value && (!hasActiveRoute.value || failedRoute.value.session)
      ? failedRoute.value
      : undefined,
)
const recoveryDestination = computed(() => {
  if (fullPageError.value?.session)
    return fullPageError.value.status === 403 ? 'login' : null
  return 'dashboard'
})

onErrorCaptured((error) => {
  if (fullPageError.value) return
  console.error(error)
  hasRuntimeError.value = true
  return false
})

function dismissRouteError(): void {
  failedRoute.value = undefined
}

function reloadFailedRoute(): void {
  if (hasRuntimeError.value) {
    window.location.reload()
    return
  }
  if (!failedRoute.value) return
  const destination = new URL(failedRoute.value.href, window.location.href)
  if (destination.href === window.location.href) window.location.reload()
  else window.location.assign(destination.href)
}
</script>

<template>
  <PageErrorView
    v-if="fullPageError"
    :status="fullPageError.status"
    :destination="recoveryDestination"
    :document-navigation="hasRuntimeError"
    retry
    @retry="reloadFailedRoute"
  />
  <UiNotificationHost v-if="!fullPageError" />
  <RouterView v-if="!fullPageError" v-slot="{ Component, route }">
    <AdminLayout v-if="route.meta.requiresAuth">
      <KeepAlive
        :key="importSessionKey"
        :include="[
          'ProductImportView',
          'ProductPriceStatusImportView',
          'ProductGroupImportView',
        ]"
      >
        <component :is="Component" />
      </KeepAlive>
    </AdminLayout>
    <AuthLayout v-else-if="route.meta.guestOnly">
      <component :is="Component" />
    </AuthLayout>
    <component :is="Component" v-else :key="route.path" />
  </RouterView>
  <UiDialog
    v-if="!fullPageError"
    :open="Boolean(failedRoute)"
    labelledby="route-load-error-title"
    describedby="route-load-error-description"
    panel-class="w-full max-w-md overflow-auto p-6"
    @close="dismissRouteError"
  >
    <UiAlert id="route-load-error-title">Не удалось загрузить страницу</UiAlert>
    <p
      id="route-load-error-description"
      class="mt-3 text-sm leading-6 text-gray-500"
    >
      При обновлении могут потеряться несохранённые изменения.
    </p>
    <div class="mt-6 flex flex-wrap justify-end gap-3">
      <UiButton type="button" variant="surface" @click="dismissRouteError"
        >Остаться на странице</UiButton
      >
      <UiButton type="button" @click="reloadFailedRoute"
        >Обновить страницу</UiButton
      >
    </div>
  </UiDialog>
</template>
