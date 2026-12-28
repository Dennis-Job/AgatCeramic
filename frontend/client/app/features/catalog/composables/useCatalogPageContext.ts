import type { ComputedRef, Ref } from 'vue'
import type { PublicBrand } from '~/features/brands/types/brand'
import type { PublicCollection } from '~/features/collections/types/collection'
import type {
  CatalogDraft,
  CatalogNavigation,
  CatalogQuery,
  PublicCategory,
  StandaloneCatalog,
} from '../types/catalog'
import { validCatalogSort } from '../utils/catalogSort'
import { useCatalogAppliedFilters } from './useCatalogAppliedFilters'

interface CatalogPageContext {
  preview?: boolean
  brand?: PublicBrand
  category?: PublicCategory
  collection?: PublicCollection
}

/** Resolves the applied and draft navigation within the page's fixed scope. */
export function useCatalogPageContext(
  props: Readonly<CatalogPageContext>,
  catalog: ComputedRef<StandaloneCatalog | undefined>,
  query: ComputedRef<CatalogQuery>,
  draft: Ref<CatalogDraft>,
  draftNavigation: ComputedRef<CatalogNavigation | undefined>,
) {
  const route = useRoute()
  const usesScopedCategories = computed(
    () => !!(props.brand || props.collection || props.preview),
  )
  const hasBrandScope = computed(
    () =>
      !!(props.brand || props.collection) ||
      (!!props.preview && !!query.value.brand),
  )
  const categoryScope = computed(() =>
    props.collection ? 'collection' : hasBrandScope.value ? 'brand' : undefined,
  )
  const draftCategoryScope = computed(() =>
    props.collection
      ? 'collection'
      : usesScopedCategories.value && draft.value.brand
        ? 'brand'
        : undefined,
  )
  const scopeCategories = computed(
    () =>
      (usesScopedCategories.value &&
        catalog.value?.category_navigation?.categories) ||
      catalog.value?.categories ||
      [],
  )
  const scopeTotal = computed(() => catalog.value?.category_navigation?.total)
  const listingTitle = computed(() =>
    props.category
      ? 'Товары категории'
      : scopeCategories.value.find(
          (category) => category.slug === query.value.category,
        )?.name || (props.collection ? 'Все товары коллекции' : 'Все товары'),
  )
  const categoryIntro = computed(() =>
    props.category?.imageUrl
      ? { imageUrl: props.category.imageUrl, imageAlt: props.category.name }
      : null,
  )
  const draftCategories = computed(() =>
    usesScopedCategories.value
      ? draftNavigation.value?.categories ||
        (draft.value.brand === (query.value.brand || '')
          ? scopeCategories.value
          : [])
      : scopeCategories.value,
  )
  const scoped = computed(() => !!(query.value.brand || query.value.category))
  const catalogLink = computed(() => {
    const sort = validCatalogSort(query.value.sort)
    return `${props.preview ? route.path : '/catalog'}${sort ? '?sort=' + encodeURIComponent(sort) : ''}#catalog-products`
  })
  const appliedChips = useCatalogAppliedFilters(catalog, query)
  const chips = computed(() =>
    appliedChips.value.filter((chip) => {
      if (chip.key === 'brand') return !(props.brand || props.collection)
      if (chip.key === 'category') return !props.category
      return true
    }),
  )
  const emptyScope = computed(
    () =>
      (props.collection && scopeTotal.value === 0) ||
      (props.category &&
        catalog.value?.meta.total === 0 &&
        !chips.value.length),
  )

  return {
    hasBrandScope,
    categoryScope,
    draftCategoryScope,
    scopeCategories,
    scopeTotal,
    listingTitle,
    categoryIntro,
    draftCategories,
    scoped,
    catalogLink,
    chips,
    emptyScope,
  }
}
