<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue'
import { ChevronDown, SlidersHorizontal, X } from '@lucide/vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiSelect from '../../../components/ui/UiSelect.vue'
import UiSegmentedControl from '../../../components/ui/UiSegmentedControl.vue'
import ProductSortMenu from './ProductSortMenu.vue'
import type {
  ProductListFilters,
  ProductSort,
  SortDirection,
} from '../types/product.types'

type FilterOption = { value: string; label: string; count?: number | null }

const {
  filters,
  filterCategoryOptions,
  filterBrandOptions,
  activityOptions,
  saleOptions,
} = defineProps<{
  filters: Readonly<ProductListFilters>
  filterCategoryOptions: FilterOption[]
  filterBrandOptions: FilterOption[]
  activityOptions: FilterOption[]
  saleOptions: FilterOption[]
  filterCountsLoading: boolean
  filterCountsError: string
  productCountUnavailable: boolean
  productCountLabel: string
  hasActiveFilters: boolean
  sort: ProductSort
  direction: SortDirection
  loading: boolean
}>()
const emit = defineEmits<{
  changeFilter: [key: keyof ProductListFilters, value: string]
  resetFilters: []
  setSort: [field: ProductSort, direction: SortDirection]
}>()

const expanded = ref(false)
const id = useId()
const root = ref<HTMLFormElement | null>(null)
const chips = computed(() => {
  const values: Array<{ key: keyof ProductListFilters; label: string }> = []
  if (filters.search.trim())
    values.push({
      key: 'search',
      label: `Поиск: ${filters.search.trim()}`,
    })
  for (const [key, options] of [
    ['category_id', filterCategoryOptions],
    ['brand_id', filterBrandOptions],
    ['is_active', activityOptions],
    ['is_on_sale', saleOptions],
  ] as const) {
    const value = filters[key]
    if (value !== '')
      values.push({
        key,
        label: options.find((option) => option.value === value)?.label ?? value,
      })
  }
  return values
})
async function clearFilter(key: keyof ProductListFilters) {
  const buttons = Array.from(
    root.value?.querySelectorAll<HTMLButtonElement>('[data-filter-chip]') ?? [],
  )
  const focused = buttons.indexOf(document.activeElement as HTMLButtonElement)
  emit('changeFilter', key, '')
  await nextTick()
  if (focused >= 0) {
    const remaining =
      root.value?.querySelectorAll<HTMLButtonElement>('[data-filter-chip]')
    ;(
      remaining?.item(Math.min(focused, remaining.length - 1)) ??
      root.value?.querySelector<HTMLInputElement>('input')
    )?.focus()
  }
}
async function clearAll() {
  emit('resetFilters')
  await nextTick()
  root.value?.querySelector<HTMLInputElement>('input')?.focus()
}
</script>

<template>
  <form ref="root" class="admin-container" role="search" @submit.prevent>
    <div class="flex items-start gap-2 sm:gap-3">
      <UiInput
        :model-value="filters.search"
        class="min-w-0 flex-1"
        aria-label="Поиск"
        searchable
        placeholder="Название, SKU, артикул"
        @update:model-value="emit('changeFilter', 'search', $event)"
      />
      <UiButton
        type="button"
        :variant="expanded || chips.length ? 'secondary' : 'surface'"
        class="shrink-0"
        :class="{
          'border border-primary-200 text-primary-500':
            expanded || chips.length,
        }"
        :aria-expanded="expanded"
        :aria-label="chips.length ? `Фильтры: ${chips.length}` : 'Фильтры'"
        :aria-controls="`${id}-panel`"
        @click="expanded = !expanded"
      >
        <SlidersHorizontal :size="18" aria-hidden="true" /><span
          >Фильтры<span v-if="chips.length" class="ml-1.5 tabular-nums">{{
            chips.length
          }}</span></span
        >
        <ChevronDown
          :size="16"
          class="hidden transition-transform sm:block"
          :class="{ 'rotate-180': expanded }"
          aria-hidden="true"
        />
      </UiButton>
    </div>
    <div
      v-show="expanded"
      :id="`${id}-panel`"
      class="mt-4 rounded-xl bg-gray-50 p-4 sm:p-5"
    >
      <div
        class="grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(8rem,1fr)_minmax(8rem,1fr)_minmax(0,max-content)_minmax(0,max-content)] lg:items-center"
      >
        <UiSelect
          :model-value="filters.category_id"
          :options="filterCategoryOptions"
          accessible-name="Категория"
          search-placeholder="Начните вводить название категории"
          searchable
          @update:model-value="emit('changeFilter', 'category_id', $event)"
        />
        <UiSelect
          :model-value="filters.brand_id"
          :options="filterBrandOptions"
          accessible-name="Бренд"
          search-placeholder="Начните вводить название бренда"
          searchable
          @update:model-value="emit('changeFilter', 'brand_id', $event)"
        />
        <UiSegmentedControl
          :model-value="filters.is_on_sale"
          class="sm:col-span-2 lg:col-span-1 [&>div>label:first-child]:shrink-0 [&>div>label:first-child]:whitespace-nowrap"
          label="Распродажа"
          hide-label
          :counts-loading="filterCountsLoading"
          name="product-sale-filter"
          :options="saleOptions"
          fit-content
          @update:model-value="
            emit('changeFilter', 'is_on_sale', String($event))
          "
        />
        <UiSegmentedControl
          :model-value="filters.is_active"
          class="sm:col-span-2 lg:col-span-1 [&>div>label:first-child]:shrink-0 [&>div>label:first-child]:whitespace-nowrap"
          label="Активность"
          hide-label
          :counts-loading="filterCountsLoading"
          name="product-activity-filter"
          :options="activityOptions"
          fit-content
          @update:model-value="
            emit('changeFilter', 'is_active', String($event))
          "
        />
      </div>
    </div>
    <div v-if="hasActiveFilters" class="mt-3 flex flex-wrap items-center gap-2">
      <UiButton
        v-for="chip in chips"
        :key="chip.key"
        type="button"
        variant="secondary"
        size="sm"
        class="max-w-full text-left"
        data-filter-chip
        :aria-label="`Убрать фильтр: ${chip.label}`"
        @click="clearFilter(chip.key)"
      >
        <span class="min-w-0 [overflow-wrap:anywhere]">{{ chip.label }}</span
        ><X :size="14" class="shrink-0" aria-hidden="true" />
      </UiButton>
      <UiButton
        type="button"
        variant="primary-ghost"
        size="sm"
        @click="clearAll"
        >Сбросить фильтры</UiButton
      >
    </div>
    <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p
        data-testid="product-count"
        class="text-sm text-gray-500"
        :class="{ 'text-error-500': productCountUnavailable }"
      >
        {{ productCountLabel }}
      </p>
      <ProductSortMenu
        :sort="sort"
        :direction="direction"
        :loading="loading"
        @set-sort="(field, order) => emit('setSort', field, order)"
      />
    </div>
    <p v-if="filterCountsError" class="mt-2 text-xs text-gray-500" role="alert">
      {{ filterCountsError }}
    </p>
  </form>
</template>
