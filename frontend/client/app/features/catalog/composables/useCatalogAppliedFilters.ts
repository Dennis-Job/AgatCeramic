import type { ComputedRef, Ref } from 'vue'
import type { CatalogQuery, StandaloneCatalog } from '../types/catalog'
import { parseCatalogAttributes } from '../utils/catalogFilterQuery'
import { catalogAttributeChips } from '../utils/catalogAttributeLabels'
import { formatMoney } from '~/utils/formatMoney'

export function useCatalogAppliedFilters(
  catalog: Ref<StandaloneCatalog | null | undefined>,
  query: ComputedRef<CatalogQuery>,
) {
  const filters = computed(
    () =>
      catalog.value?.filters || { brands: [], collections: [], attributes: [] },
  )
  const chips = computed(() =>
    Object.entries(query.value).flatMap(([key, value]) => {
      if (key === 'page' || key === 'sort' || key === 'collection_slug')
        return []
      if ((key === 'in_stock' || key === 'is_on_sale') && value !== '1')
        return []
      if (key === 'attributes')
        return catalogAttributeChips(
          parseCatalogAttributes(value),
          filters.value.attributes,
        )
      const label =
        key === 'category'
          ? catalog.value?.categories.find((item) => item.slug === value)
              ?.name || value
          : key === 'brand'
            ? catalog.value?.category_navigation?.brand?.name ||
              catalog.value?.brand_navigation.find(
                (item) => item.slug === value,
              )?.name ||
              filters.value.brands.find((item) => item.slug === value)?.name ||
              value
            : key === 'in_stock'
              ? 'В наличии'
              : key === 'is_on_sale'
                ? 'Распродажа'
                : key === 'price_from'
                  ? 'Цена от ' + formatMoney(value)
                  : key === 'price_to'
                    ? 'Цена до ' + formatMoney(value)
                    : value
      const prefix =
        key === 'brand' ? 'Бренд: ' : key === 'category' ? 'Категория: ' : ''
      return [{ key, id: '', label: prefix + label }]
    }),
  )

  return chips
}
