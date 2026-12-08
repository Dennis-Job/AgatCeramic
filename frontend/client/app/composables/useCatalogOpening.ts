/** Lets the app announce the incoming listing while Nuxt waits to restore scroll. */
export function useCatalogOpening() {
  const pending = useState('catalog-listings-opening', () => 0)
  const nuxtApp = useNuxtApp()

  function waitFor<T>(request: PromiseLike<T>, loading: boolean) {
    if (import.meta.server || nuxtApp.isHydrating || !loading) return request

    pending.value += 1
    let active = true
    function finish() {
      if (!active) return
      active = false
      pending.value -= 1
    }

    onScopeDispose(finish)
    return Promise.resolve(request).finally(finish)
  }

  return { pending, waitFor }
}
