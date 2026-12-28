import type { Ref } from 'vue'
import type { CatalogDraft } from '../types/catalog'
import { validCatalogPrices } from '../utils/catalogPrices'

/** Owns automatic desktop application and cancellation of all pending input. */
export function useCatalogFilterApply(
  model: Ref<CatalogDraft>,
  form: Ref<HTMLFormElement | null>,
  autoApply: () => boolean,
  apply: (automatic: boolean) => void,
  resetFilters: () => void,
) {
  const route = useRoute()
  let timer: ReturnType<typeof setTimeout> | undefined
  let media: MediaQueryList | undefined
  function cancel() {
    clearTimeout(timer)
    timer = undefined
  }
  function queueApply(delay = 0) {
    if (!autoApply()) return
    cancel()
    timer = setTimeout(() => {
      timer = undefined
      if (
        window.matchMedia('(min-width: 1024px)').matches &&
        form.value?.checkValidity() &&
        validCatalogPrices(model.value.price_from, model.value.price_to)
      )
        apply(true)
    }, delay)
  }
  function submit() {
    cancel()
    const automatic =
      autoApply() && window.matchMedia('(min-width: 1024px)').matches
    if (
      automatic &&
      (!form.value?.checkValidity() ||
        !validCatalogPrices(model.value.price_from, model.value.price_to))
    )
      return
    apply(automatic)
  }
  function reset() {
    cancel()
    resetFilters()
  }
  watch(() => route.fullPath, cancel)
  onMounted(() => {
    media = window.matchMedia('(min-width: 1024px)')
    media.addEventListener('change', cancel)
  })
  onBeforeUnmount(() => {
    cancel()
    media?.removeEventListener('change', cancel)
  })

  return { queueApply, submit, reset }
}
