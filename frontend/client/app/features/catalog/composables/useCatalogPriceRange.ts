import type { Ref } from 'vue'
import type { CatalogDraft, CatalogFilters } from '../types/catalog'

export function useCatalogPriceRange(
  model: Ref<CatalogDraft>,
  filters: () => CatalogFilters,
) {
  const priceBounds = computed(() => {
    const range = filters().price_range
    if (!range) return null
    const min = Math.round(Number(range.min) * 100)
    const max = Math.round(Number(range.max) * 100)
    if (
      !Number.isSafeInteger(min) ||
      !Number.isSafeInteger(max) ||
      min < 0 ||
      max < min
    )
      return null
    return { min, max }
  })
  const sliderFrom = computed({
    get: () =>
      Math.min(
        sliderTo.value,
        Math.max(
          priceBounds.value?.min ?? 0,
          Math.round(
            Number(model.value.price_from || filters().price_range?.min || 0) *
              100,
          ) || 0,
        ),
      ),
    set: (value: number) => {
      model.value.price_from = (value / 100).toFixed(2)
    },
  })
  const sliderTo = computed({
    get: () =>
      Math.max(
        priceBounds.value?.min ?? 0,
        Math.min(
          priceBounds.value?.max ?? 0,
          Math.round(
            Number(model.value.price_to || filters().price_range?.max || 0) *
              100,
          ) || 0,
        ),
      ),
    set: (value: number) => {
      model.value.price_to = (value / 100).toFixed(2)
    },
  })
  function priceHint(value?: string) {
    return value
      ? Number(value).toLocaleString('ru-RU', { maximumFractionDigits: 2 })
      : undefined
  }
  function sliderPrice(value: number) {
    return (value / 100).toLocaleString('ru-RU', {
      style: 'currency',
      currency: 'RUB',
    })
  }

  return { priceBounds, sliderFrom, sliderTo, priceHint, sliderPrice }
}
