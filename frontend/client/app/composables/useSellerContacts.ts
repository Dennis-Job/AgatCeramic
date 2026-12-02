import type { NuxtApp } from '#app'
import { fetchSellerContacts } from '~/services/contentPages'
import type { SellerContacts } from '~/types/contentPage'

const serverRequests = new WeakMap<NuxtApp, Promise<SellerContacts>>()

function requestSellerContacts(app: NuxtApp, base: string) {
  if (import.meta.client) return fetchSellerContacts(base)

  const existing = serverRequests.get(app)
  if (existing) return existing

  const request = fetchSellerContacts(base)
  serverRequests.set(app, request)
  return request
}

export function prefetchSellerContacts() {
  if (import.meta.server) {
    const { requestBase } = usePublicApiConfig()
    // Start the request without delaying layout setup. AsyncData owns its error state.
    void requestSellerContacts(useNuxtApp(), requestBase).catch(() => undefined)
  }
}

export function useSellerContacts() {
  const { requestBase } = usePublicApiConfig()
  return useAsyncData(
    'seller-contacts',
    (app) => requestSellerContacts(app, requestBase),
    { dedupe: 'defer' },
  )
}
