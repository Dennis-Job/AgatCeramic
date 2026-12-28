import { useCatalog } from './useCatalog'

/** Coordinates the editable drawer and the applied URL-backed catalog. */
export function useCatalogWorkspace(scope: Parameters<typeof useCatalog>[0]) {
  const drawer = ref(false)
  const catalog = useCatalog(scope, () => drawer.value)

  function openFilters() {
    catalog.restoreDraft()
    drawer.value = true
  }
  function closeFilters() {
    drawer.value = false
    catalog.restoreDraft()
  }
  async function commit(close?: () => void, automatic = false) {
    await catalog.apply(automatic)
    close?.()
  }
  const sorting = computed({
    get: () => catalog.query.value.sort || 'name_asc',
    set: (value) => {
      void catalog.sort(value)
    },
  })
  return {
    ...catalog,
    drawer,
    openFilters,
    closeFilters,
    commit,
    sorting,
    clear: catalog.reset,
    clearFilters: catalog.resetFilters,
  }
}
