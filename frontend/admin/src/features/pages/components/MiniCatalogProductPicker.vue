<script setup lang="ts">
import { nextTick, ref, useId, watch } from 'vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiDialog from '../../../components/ui/UiDialog.vue'
import UiField from '../../../components/ui/UiField.vue'
import UiImagePreview from '../../../components/ui/UiImagePreview.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiNotification from '../../../components/ui/UiNotification.vue'
import UiPagination from '../../../components/ui/UiPagination.vue'
import type { PaginatedResponse } from '../../../services/pagination'
import {
  searchMiniCatalogProducts,
  type MiniCatalogProduct,
} from '../services/miniCatalog'

const props = defineProps<{
  open: boolean
  remaining: number
  selectedIds: ReadonlySet<number>
  replacing: boolean
}>()
const emit = defineEmits<{
  close: []
  select: [product: MiniCatalogProduct]
}>()
const titleId = useId()
const doneButton = ref<InstanceType<typeof UiButton> | null>(null)
const query = ref('')
const submittedQuery = ref('')
const results = ref<PaginatedResponse<MiniCatalogProduct>>()
const loading = ref(false)
const error = ref('')
const announcement = ref('')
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
    (!props.replacing && !props.remaining) ||
    props.selectedIds.has(product.id)
  )
    return
  emit('select', product)
  if (props.replacing) return
  announcement.value = `Добавлен товар «${product.name}».`
  await nextTick()
  const nextProduct = results.value?.data.find(
    ({ id }) => !props.selectedIds.has(id),
  )
  const nextButton =
    nextProduct && props.remaining
      ? document.getElementById(`${titleId}-product-${nextProduct.id}`)
      : null
  const focusTarget = nextButton ?? doneButton.value?.$el
  focusTarget?.focus()
}

function selectionLabel(productId: number) {
  if (props.selectedIds.has(productId)) return 'Добавлен'
  return props.replacing ? 'Выбрать' : 'Добавить'
}
</script>

<template>
  <UiDialog
    :open="open"
    :labelledby="titleId"
    panel-class="w-full max-w-xl overflow-y-auto overscroll-contain rounded-xl bg-white p-4 shadow-xl sm:p-6"
    @close="emit('close')"
  >
    <div class="min-w-0 space-y-4">
      <h2 :id="titleId" class="text-lg font-bold text-gray-500">
        {{ replacing ? 'Выбрать товар' : 'Выбрать товары' }}
      </h2>
      <form
        class="flex flex-wrap items-end gap-3"
        @submit.prevent="load(query)"
      >
        <UiField
          class="min-w-0 flex-1 basis-48"
          label="Название, артикул или SKU"
        >
          <UiInput
            v-model="query"
            type="search"
            maxlength="100"
            placeholder="Не менее двух символов"
          />
        </UiField>
        <UiButton
          type="submit"
          :loading="loading"
          :disabled="query.trim().length < 2"
          >Найти</UiButton
        >
      </form>
      <p v-if="!replacing" class="text-sm text-gray-500" role="status">
        {{ announcement }}
        {{
          remaining
            ? `Можно добавить ещё ${remaining}.`
            : 'На вкладке уже девять товаров.'
        }}
      </p>
      <UiNotification v-if="error">{{ error }}</UiNotification>
      <p v-if="loading" class="text-sm text-gray-500" role="status">
        Поиск товаров…
      </p>
      <template v-else-if="results">
        <p
          v-if="!results.data.length"
          class="text-sm text-gray-500"
          role="status"
        >
          Товары не найдены.
        </p>
        <ul v-else class="divide-y divide-gray-200">
          <li
            v-for="product in results.data"
            :key="product.id"
            class="flex flex-wrap items-center gap-3 py-3"
          >
            <UiImagePreview :url="product.image_url" alt="" compact />
            <div class="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">
              <p class="font-medium text-gray-500">{{ product.name }}</p>
              <p class="text-gray-500">{{ product.sku }}</p>
            </div>
            <UiButton
              :id="`${titleId}-product-${product.id}`"
              type="button"
              variant="surface"
              size="sm"
              :aria-label="`${selectionLabel(product.id)} товар «${product.name}»`"
              :disabled="
                (!replacing && !remaining) || selectedIds.has(product.id)
              "
              @click="selectProduct(product)"
              >{{ selectionLabel(product.id) }}</UiButton
            >
          </li>
        </ul>
        <UiPagination
          :meta="results.meta"
          @change="load(submittedQuery, $event)"
        />
      </template>
      <div class="flex justify-end">
        <UiButton
          ref="doneButton"
          type="button"
          variant="secondary"
          @click="emit('close')"
          >{{ replacing ? 'Отмена' : 'Готово' }}</UiButton
        >
      </div>
    </div>
  </UiDialog>
</template>
