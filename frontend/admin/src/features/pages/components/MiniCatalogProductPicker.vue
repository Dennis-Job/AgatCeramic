<script setup lang="ts">
import { Check, Plus, Search, X } from '@lucide/vue'
import { computed, nextTick, ref, useId, watch } from 'vue'
import UiBadge from '../../../components/ui/UiBadge.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiDialog from '../../../components/ui/UiDialog.vue'
import UiDialogFooter from '../../../components/ui/UiDialogFooter.vue'
import UiEmptyState from '../../../components/ui/UiEmptyState.vue'
import UiField from '../../../components/ui/UiField.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiLoadingState from '../../../components/ui/UiLoadingState.vue'
import UiNotification from '../../../components/ui/UiNotification.vue'
import UiPagination from '../../../components/ui/UiPagination.vue'
import type { PaginatedResponse } from '../../../services/pagination'
import {
  searchMiniCatalogProducts,
  type MiniCatalogProduct,
} from '../services/miniCatalog'
import type { MiniCatalogCard } from '../types/block.types'
import MiniCatalogProductSummary from './MiniCatalogProductSummary.vue'

const props = defineProps<{
  open: boolean
  tabTitle: string
  selection: {
    card: MiniCatalogCard
    product: MiniCatalogProduct | null | undefined
  }[]
  selectionError: string
  limit: number
  replacing: boolean
}>()
const emit = defineEmits<{
  close: []
  retrySelection: []
  select: [product: MiniCatalogProduct]
}>()
const titleId = useId()
const selectionId = useId()
const resultsId = useId()
const doneButton = ref<InstanceType<typeof UiButton> | null>(null)
const selectionList = ref<HTMLUListElement | null>(null)
const query = ref('')
const submittedQuery = ref('')
const results = ref<PaginatedResponse<MiniCatalogProduct>>()
const loading = ref(false)
const error = ref('')
const announcement = ref('')
const hasSpace = computed(() => props.selection.length < props.limit)
const selectedIds = computed(
  () => new Set(props.selection.map(({ card }) => card.product_id)),
)
const selectionNeedsRetry = computed(
  () =>
    props.selectionError &&
    props.selection.some(
      ({ card, product }) => card.product_id && product === undefined,
    ),
)
const actionLabel = computed(() => (props.replacing ? 'Выбрать' : 'Добавить'))
let searchVersion = 0

watch(
  () => props.open,
  (open) => {
    if (open) return
    searchVersion++
    query.value = ''
    submittedQuery.value = ''
    results.value = undefined
    loading.value = false
    error.value = ''
    announcement.value = ''
  },
)

async function load(search: string, page = 1) {
  if (search.trim().length < 2) return
  const version = ++searchVersion
  submittedQuery.value = search.trim()
  loading.value = true
  error.value = ''
  try {
    const result = await searchMiniCatalogProducts(submittedQuery.value, page)
    if (version === searchVersion) results.value = result
  } catch (reason) {
    if (version === searchVersion) {
      results.value = undefined
      error.value =
        reason instanceof Error ? reason.message : 'Поиск недоступен.'
    }
  } finally {
    if (version === searchVersion) loading.value = false
  }
}

async function selectProduct(product: MiniCatalogProduct) {
  if (
    (!props.replacing && !hasSpace.value) ||
    selectedIds.value.has(product.id)
  )
    return
  emit('select', product)
  if (props.replacing) return
  announcement.value = `Добавлен товар «${product.name}».`
  await nextTick()
  if (selectionList.value)
    selectionList.value.scrollTop = selectionList.value.scrollHeight
  const nextProduct = results.value?.data.find(
    ({ id }) => !selectedIds.value.has(id),
  )
  const nextButton =
    nextProduct && hasSpace.value
      ? document.getElementById(`${titleId}-product-${nextProduct.id}`)
      : null
  const focusTarget = nextButton ?? doneButton.value?.$el
  focusTarget?.focus()
}

function retrySelection() {
  selectionList.value?.focus({ preventScroll: true })
  emit('retrySelection')
}

function cardDetail(
  card: MiniCatalogCard,
  product: MiniCatalogProduct | null | undefined,
) {
  if (product) return product.sku
  if (!card.product_id) return 'Карточка без привязки'
  if (product === null) return 'Товар недоступен на витрине'
  return props.selectionError ? 'Данные не загружены' : 'Загрузка данных…'
}
</script>

<template>
  <UiDialog
    :open="open"
    :labelledby="titleId"
    panel-class="flex w-full max-w-4xl flex-col overflow-hidden"
    @close="emit('close')"
  >
    <header class="shrink-0 space-y-4 px-4 pt-4 pb-3 sm:px-6 sm:pt-6">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0 wrap-anywhere">
          <h2 :id="titleId" class="text-xl font-bold text-gray-700">
            {{ replacing ? 'Выбрать товар' : 'Выбрать товары' }}
          </h2>
        </div>
        <UiButton
          type="button"
          variant="surface"
          class="shrink-0"
          aria-label="Закрыть окно выбора товаров"
          @click="emit('close')"
        >
          <X :size="20" aria-hidden="true" />
        </UiButton>
      </div>
      <form class="flex items-end gap-2 sm:gap-3" @submit.prevent="load(query)">
        <UiField class="min-w-0 flex-1" label="Название, артикул или SKU">
          <UiInput
            v-model="query"
            role="searchbox"
            enterkeyhint="search"
            maxlength="100"
            data-autofocus
          />
        </UiField>
        <UiButton
          type="submit"
          class="shrink-0"
          :loading="loading"
          :disabled="query.trim().length < 2"
        >
          <Search :size="16" class="hidden sm:block" aria-hidden="true" />
          Найти
        </UiButton>
      </form>
    </header>
    <div class="min-h-0 overflow-y-auto overscroll-contain px-4 py-2 sm:px-6">
      <div
        class="grid items-start gap-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
      >
        <section
          :aria-labelledby="selectionId"
          class="space-y-3 rounded-2xl bg-gray-50 p-3 sm:p-4 md:col-start-2 md:row-start-1"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 :id="selectionId" class="font-bold text-gray-700">
              Уже в подборке
            </h3>
            <UiBadge tone="primary"
              >{{ selection.length }} из {{ limit }}</UiBadge
            >
          </div>
          <p class="text-sm wrap-anywhere text-gray-500">
            Вкладка «{{ tabTitle }}»
          </p>
          <p v-if="!selection.length" class="text-sm text-gray-500">
            В этой вкладке пока нет товаров.
          </p>
          <div v-if="selectionNeedsRetry" class="space-y-2">
            <UiNotification>{{ selectionError }}</UiNotification>
            <UiButton
              type="button"
              variant="surface"
              size="sm"
              @click="retrySelection"
            >
              Повторить загрузку
            </UiButton>
          </div>
          <ul
            v-if="selection.length"
            ref="selectionList"
            :aria-labelledby="selectionId"
            tabindex="0"
            class="admin-focus max-h-52 space-y-2 overflow-y-auto overscroll-contain rounded-lg md:max-h-80"
          >
            <li
              v-for="{ card, product } in selection"
              :key="card.id"
              class="flex rounded-lg bg-white p-2"
            >
              <MiniCatalogProductSummary
                :name="
                  product?.name ||
                  card.name ||
                  (card.product_id
                    ? `Товар № ${card.product_id}`
                    : 'Карточка без товара')
                "
                :image-url="
                  product ? product.image_url : (card.image_url ?? null)
                "
                :detail="cardDetail(card, product)"
              />
            </li>
          </ul>
          <p v-if="!replacing && !hasSpace" class="text-sm text-gray-500">
            Лимит вкладки достигнут.
          </p>
        </section>
        <section
          :aria-labelledby="resultsId"
          class="min-w-0 space-y-3 md:col-start-1 md:row-start-1"
        >
          <h3 :id="resultsId" class="font-bold text-gray-700">
            Результаты поиска
          </h3>
          <UiNotification v-if="error">{{ error }}</UiNotification>
          <UiLoadingState v-else-if="loading" label="Поиск товаров…" />
          <UiEmptyState
            v-else-if="!results"
            label="Введите не менее двух символов для поиска"
          />
          <UiEmptyState
            v-else-if="!results.data.length"
            label="Товары не найдены"
          />
          <template v-else>
            <ul class="space-y-2">
              <li
                v-for="product in results.data"
                :key="product.id"
                class="flex items-center gap-2 rounded-lg border p-2 max-sm:flex-wrap sm:gap-3"
                :class="
                  selectedIds.has(product.id)
                    ? 'border-primary-100 bg-primary-50'
                    : 'border-gray-200'
                "
              >
                <MiniCatalogProductSummary
                  class="max-sm:basis-full"
                  :name="product.name"
                  :image-url="product.image_url"
                  :detail="product.sku"
                />
                <UiBadge
                  v-if="selectedIds.has(product.id)"
                  tone="primary"
                  class="shrink-0 gap-1 max-sm:ml-auto"
                >
                  <Check :size="14" aria-hidden="true" />
                  Добавлен
                </UiBadge>
                <UiButton
                  v-else
                  :id="`${titleId}-product-${product.id}`"
                  type="button"
                  variant="surface"
                  size="sm"
                  class="shrink-0 max-sm:ml-auto"
                  :aria-label="`${actionLabel} товар «${product.name}»`"
                  :disabled="!replacing && !hasSpace"
                  @click="selectProduct(product)"
                >
                  <Plus
                    v-if="!replacing"
                    :size="14"
                    class="hidden sm:block"
                    aria-hidden="true"
                  />
                  {{ actionLabel }}
                </UiButton>
              </li>
            </ul>
            <UiPagination
              :meta="results.meta"
              @change="load(submittedQuery, $event)"
            />
          </template>
        </section>
      </div>
    </div>
    <p class="sr-only" role="status">{{ announcement }}</p>
    <UiDialogFooter flush>
      <UiButton
        ref="doneButton"
        type="button"
        :variant="replacing ? 'secondary' : 'primary'"
        @click="emit('close')"
        >{{ replacing ? 'Отмена' : 'Готово' }}</UiButton
      >
    </UiDialogFooter>
  </UiDialog>
</template>
