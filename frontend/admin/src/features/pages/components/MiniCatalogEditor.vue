<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Plus,
  Trash2,
} from '@lucide/vue'
import ConfirmDialog from '../../../components/shared/ConfirmDialog.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiField from '../../../components/ui/UiField.vue'
import UiImagePreview from '../../../components/ui/UiImagePreview.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiNotification from '../../../components/ui/UiNotification.vue'
import UiTabs from '../../../components/ui/UiTabs.vue'
import UiTextarea from '../../../components/ui/UiTextarea.vue'
import {
  getMiniCatalogProducts,
  type MiniCatalogProduct,
} from '../services/miniCatalog'
import type { MiniCatalogBlock, MiniCatalogCard } from '../types/block.types'
import MiniCatalogProductPicker from './MiniCatalogProductPicker.vue'

const props = defineProps<{ catalog: MiniCatalogBlock; disabled: boolean }>()
const tabsId = useId()
const tabs = computed(() => props.catalog.tabs ?? [])
const selected = ref(tabs.value[0]?.id ?? '')
const activeIndex = computed(() =>
  tabs.value.findIndex(({ id }) => id === selected.value),
)
const active = computed(() => tabs.value[activeIndex.value])
const pickerOpen = ref(false)
const replacingId = ref<string | null>(null)
const products = ref(new Map<number, MiniCatalogProduct | null>())
const loading = ref(false)
const loadError = ref('')
const retry = ref(0)
const removingTab = ref(false)
const addTabButton = ref<InstanceType<typeof UiButton> | null>(null)
const productLimit = 9
const remaining = computed(
  () => productLimit - (active.value?.items.length ?? 0),
)
const selection = computed(() =>
  (active.value?.items ?? []).map((card) => ({
    card,
    product: productFor(card),
  })),
)
const productIds = computed(() =>
  [
    ...new Set(
      tabs.value.flatMap((tab) =>
        tab.items.flatMap((card) => (card.product_id ? [card.product_id] : [])),
      ),
    ),
  ]
    .sort((a, b) => a - b)
    .join(','),
)

watch(tabs, (value) => {
  if (!value.some(({ id }) => id === selected.value))
    selected.value = value[0]?.id ?? ''
})
watch(
  [productIds, retry],
  async ([key], _, onCleanup) => {
    const missingIds = key
      ? key
          .split(',')
          .map(Number)
          .filter((id) => !products.value.has(id))
      : []
    loadError.value = ''
    loading.value = missingIds.length > 0
    if (!loading.value) return

    const controller = new AbortController()
    onCleanup(() => controller.abort())
    try {
      const current = await getMiniCatalogProducts(
        missingIds,
        controller.signal,
      )
      if (controller.signal.aborted) return
      missingIds.forEach((id) => products.value.set(id, null))
      current.forEach((product) => products.value.set(product.id, product))
    } catch (reason) {
      if (!controller.signal.aborted)
        loadError.value =
          reason instanceof Error
            ? reason.message
            : 'Не удалось загрузить товары подборки.'
    } finally {
      if (!controller.signal.aborted) loading.value = false
    }
  },
  { immediate: true },
)

function move<T>(items: T[], index: number, offset: -1 | 1) {
  const next = index + offset
  if (next < 0 || next >= items.length) return
  const [item] = items.splice(index, 1)
  items.splice(next, 0, item!)
}

async function addTab() {
  const id = crypto.randomUUID()
  const data = (props.catalog.tabs ??= [])
  data.push({ id, title: '', items: [] })
  selected.value = id
  await nextTick()
  document.getElementById(`${tabsId}-${id}-title`)?.focus()
}

async function removeTab() {
  if (activeIndex.value < 0) return
  const index = activeIndex.value
  tabs.value.splice(index, 1)
  selected.value = (tabs.value[index] ?? tabs.value.at(-1))?.id ?? ''
  removingTab.value = false
  await nextTick()
  if (active.value)
    document.getElementById(`${tabsId}-${active.value.id}-title`)?.focus()
  else addTabButton.value?.$el.focus()
}

function openPicker(cardId: string | null = null) {
  replacingId.value = cardId
  pickerOpen.value = true
}

function productFor(card: MiniCatalogCard) {
  return card.product_id ? products.value.get(card.product_id) : undefined
}

async function selectProduct(product: MiniCatalogProduct) {
  const items = active.value?.items
  if (!items || items.some((card) => card.product_id === product.id)) return
  products.value.set(product.id, product)
  if (replacingId.value) {
    const id = replacingId.value
    const index = items.findIndex((card) => card.id === id)
    if (index < 0) return
    items.splice(index, 1, { id, product_id: product.id })
    await closePicker()
    document.getElementById(`${tabsId}-product-${id}`)?.focus()
  } else if (remaining.value > 0) {
    items.push({ id: crypto.randomUUID(), product_id: product.id })
  }
}

async function closePicker() {
  const replacing = replacingId.value !== null
  replacingId.value = null
  pickerOpen.value = false
  await nextTick()
  if (!replacing && !remaining.value && active.value) {
    document.getElementById(`${tabsId}-${active.value.id}-title`)?.focus()
  }
}

async function removeCard(index: number) {
  const items = active.value?.items
  if (!items) return
  items.splice(index, 1)
  const next = items[index] ?? items.at(-1)
  await nextTick()
  document
    .getElementById(next ? `${tabsId}-product-${next.id}` : `${tabsId}-picker`)
    ?.focus()
}
</script>

<template>
  <div class="min-w-0 space-y-4">
    <UiField label="Заголовок блока" required>
      <UiInput v-model="catalog.title" required maxlength="255" />
    </UiField>
    <UiField label="Описание каталога">
      <UiTextarea
        v-model="catalog.description"
        compact
        rows="3"
        maxlength="100000"
      />
    </UiField>
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h4 class="font-semibold text-gray-500">Вкладки мини-каталога</h4>
      <UiButton
        ref="addTabButton"
        type="button"
        variant="surface"
        size="sm"
        :disabled="disabled"
        @click="addTab"
      >
        <Plus :size="16" aria-hidden="true" /> Добавить вкладку
      </UiButton>
    </div>
    <p v-if="!tabs.length" class="text-sm text-gray-500">
      Добавьте вкладку и выберите товары, чтобы показать мини-каталог на сайте.
    </p>
    <template v-else>
      <UiTabs
        :id="tabsId"
        v-model="selected"
        class="mini-catalog-editor-tabs"
        label="Вкладки мини-каталога"
        :items="
          tabs.map((tab) => ({
            value: tab.id,
            label: tab.title || 'Новая вкладка',
            disabled: disabled && tab.id !== selected,
          }))
        "
      />
      <div
        v-for="(tab, index) in tabs"
        v-show="selected === tab.id"
        :id="`${tabsId}-${tab.id}-panel`"
        :key="tab.id"
        role="tabpanel"
        :aria-labelledby="`${tabsId}-${tab.id}`"
        class="min-w-0 space-y-4"
      >
        <template v-if="selected === tab.id">
          <div class="flex flex-wrap items-end gap-3">
            <UiField
              class="min-w-0 flex-1 basis-48"
              label="Название вкладки"
              required
            >
              <UiInput
                :id="`${tabsId}-${tab.id}-title`"
                v-model="tab.title"
                required
                maxlength="255"
              />
            </UiField>
            <div class="flex gap-2">
              <UiButton
                type="button"
                variant="surface"
                size="sm"
                aria-label="Переместить вкладку левее"
                :disabled="!index"
                @click="move(tabs, index, -1)"
                ><ArrowLeft :size="16" aria-hidden="true"
              /></UiButton>
              <UiButton
                type="button"
                variant="surface"
                size="sm"
                aria-label="Переместить вкладку правее"
                :disabled="index === tabs.length - 1"
                @click="move(tabs, index, 1)"
                ><ArrowRight :size="16" aria-hidden="true"
              /></UiButton>
              <UiButton
                type="button"
                variant="danger-ghost"
                size="sm"
                aria-label="Удалить вкладку"
                @click="removingTab = true"
                ><Trash2 :size="16" aria-hidden="true"
              /></UiButton>
            </div>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h4 class="font-semibold text-gray-500">
              Товары вкладки ({{ tab.items.length }} из {{ productLimit }})
            </h4>
            <UiButton
              :id="`${tabsId}-picker`"
              type="button"
              variant="surface"
              size="sm"
              :disabled="!remaining"
              @click="openPicker()"
            >
              <Plus :size="16" aria-hidden="true" /> Выбрать товары
            </UiButton>
          </div>
          <p v-if="!tab.items.length" class="text-sm text-gray-500">
            Вкладка появится на сайте после добавления товаров и публикации
            страницы.
          </p>
          <div v-if="loadError" class="space-y-2">
            <UiNotification>{{ loadError }}</UiNotification>
            <UiButton type="button" size="sm" variant="surface" @click="retry++"
              >Повторить загрузку</UiButton
            >
          </div>
          <p v-if="loading" class="text-sm text-gray-500" role="status">
            Загрузка товаров…
          </p>
          <ul v-if="tab.items.length" class="space-y-2">
            <li
              v-for="(card, cardIndex) in tab.items"
              :id="`${tabsId}-product-${card.id}`"
              :key="card.id"
              tabindex="-1"
              class="admin-focus flex min-w-0 flex-wrap items-center gap-3 rounded-lg border border-gray-200 p-3"
            >
              <UiImagePreview
                v-if="productFor(card)"
                :url="productFor(card)?.image_url ?? null"
                alt=""
                compact
              />
              <div
                class="min-w-0 flex-1 text-sm text-gray-500 [overflow-wrap:anywhere]"
              >
                <p class="font-medium">
                  {{
                    productFor(card)?.name ??
                    (card.product_id
                      ? `Товар № ${card.product_id}`
                      : card.name || 'Карточка без товара')
                  }}
                </p>
                <p v-if="productFor(card)">{{ productFor(card)?.sku }}</p>
                <p v-else-if="productFor(card) === null">
                  Товар недоступен на витрине
                </p>
                <p v-else-if="!card.product_id">
                  Выберите товар для этой карточки
                </p>
              </div>
              <div class="flex flex-wrap gap-2">
                <UiButton
                  v-if="!card.product_id || productFor(card) === null"
                  type="button"
                  variant="surface"
                  size="sm"
                  @click="openPicker(card.id)"
                  >Выбрать товар</UiButton
                >
                <div class="flex gap-2">
                  <UiButton
                    type="button"
                    variant="surface"
                    size="sm"
                    :aria-label="`Переместить товар ${cardIndex + 1} выше`"
                    :disabled="!cardIndex"
                    @click="move(tab.items, cardIndex, -1)"
                    ><ArrowUp :size="16" aria-hidden="true"
                  /></UiButton>
                  <UiButton
                    type="button"
                    variant="surface"
                    size="sm"
                    :aria-label="`Переместить товар ${cardIndex + 1} ниже`"
                    :disabled="cardIndex === tab.items.length - 1"
                    @click="move(tab.items, cardIndex, 1)"
                    ><ArrowDown :size="16" aria-hidden="true"
                  /></UiButton>
                  <UiButton
                    type="button"
                    variant="danger-ghost"
                    size="sm"
                    :aria-label="`Удалить товар ${cardIndex + 1}`"
                    @click="removeCard(cardIndex)"
                    ><Trash2 :size="16" aria-hidden="true"
                  /></UiButton>
                </div>
              </div>
            </li>
          </ul>
        </template>
      </div>
    </template>
    <MiniCatalogProductPicker
      :open="pickerOpen"
      :tab-title="active?.title || 'Новая вкладка'"
      :selection="selection"
      :selection-error="loadError"
      :limit="productLimit"
      :replacing="replacingId !== null"
      @close="closePicker"
      @retry-selection="retry++"
      @select="selectProduct"
    />
    <ConfirmDialog
      :open="removingTab"
      title="Удалить вкладку?"
      description="Карточки товаров в этой вкладке будут удалены из мини-каталога после сохранения и публикации страницы."
      @close="removingTab = false"
      @confirm="removeTab"
    />
  </div>
</template>

<style scoped>
.mini-catalog-editor-tabs :deep(.ui-tab) {
  max-width: 100%;
  overflow-wrap: anywhere;
}
</style>
