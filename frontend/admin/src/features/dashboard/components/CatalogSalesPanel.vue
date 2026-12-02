<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import UiAlert from '../../../components/ui/UiAlert.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiCard from '../../../components/ui/UiCard.vue'
import UiEmptyState from '../../../components/ui/UiEmptyState.vue'
import UiLoadingState from '../../../components/ui/UiLoadingState.vue'
import UiMonthPicker from '../../../components/ui/UiMonthPicker.vue'
import UiPagination from '../../../components/ui/UiPagination.vue'
import UiSegmentedControl from '../../../components/ui/UiSegmentedControl.vue'
import UiTable from '../../../components/ui/UiTable.vue'
import { formatMonth } from '../../../utils/month'
import type {
  CatalogSalesDimension,
  CatalogSalesReport,
} from '../types/dashboardAnalytics'
import { formatDashboardAmount } from '../utils/formatDashboardAmount'

const props = defineProps<{
  report: CatalogSalesReport | null
  loading: boolean
  error: string
}>()
const month = defineModel<string>('month', { required: true })
const dimension = defineModel<CatalogSalesDimension>('dimension', {
  required: true,
})
const emit = defineEmits<{ refresh: []; 'change-page': [page: number] }>()
const heading = ref<HTMLHeadingElement | null>(null)
const dimensionId = useId()
const dimensions = [
  {
    value: 'category',
    label: 'Категории',
    table: 'Продажи по категориям',
    column: 'Категория',
  },
  {
    value: 'brand',
    label: 'Бренды',
    table: 'Продажи по брендам',
    column: 'Бренд',
  },
  {
    value: 'product',
    label: 'Товары',
    table: 'Продажи по товарам',
    column: 'Товар',
  },
] as const
const selected = computed(() =>
  dimensions.find((option) => option.value === dimension.value)!,
)
const products = computed(() => dimension.value === 'product')
const counts = new Intl.NumberFormat('ru-RU')
const dates = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'medium',
  timeZone: 'UTC',
})
const dateRange = computed(() =>
  props.report
    ? dates.formatRange(
        new Date(props.report.start_date),
        new Date(props.report.end_date),
      )
    : '',
)

function selectDimension(value: string | number) {
  const option = dimensions.find((option) => option.value === value)
  if (option) dimension.value = option.value
}

function retry() {
  heading.value?.focus()
  emit('refresh')
}

function changePage(page: number) {
  heading.value?.focus()
  emit('change-page', page)
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2
          ref="heading"
          tabindex="-1"
          class="admin-focus rounded-lg text-lg font-bold text-gray-500"
        >
          Продажи по каталогу
        </h2>
        <p v-if="dateRange" class="text-sm text-gray-500">
          Дата оплаты · {{ dateRange }} (мск)
        </p>
      </div>
      <UiMonthPicker
        v-model="month"
        :accessible-name="`Месяц продаж: ${formatMonth(month)}`"
      />
    </div>
    <UiSegmentedControl
      :model-value="dimension"
      :options="dimensions"
      :name="`${dimensionId}-catalog-sales-dimension`"
      label="Группировка продаж"
      hide-label
      fit-content
      @update:model-value="selectDimension"
    />
    <p v-if="!products" class="text-sm text-gray-500">
      Для новых заказов используются категория и бренд на момент оформления. Для
      старых заказов берутся данные текущего каталога. Если товар старого заказа
      удалён, его категория и бренд помечаются как неопределённые.
    </p>
    <p class="sr-only" role="status">
      <template v-if="report?.rows.length">
        {{ selected.table }}. Страница {{ report.pagination.current_page }} из
        {{ report.pagination.last_page }}.
      </template>
    </p>
    <UiLoadingState v-if="loading" label="Загружаем продажи…" />
    <div v-else-if="error" class="space-y-3">
      <UiAlert>{{ error }}</UiAlert>
      <UiButton variant="secondary" @click="retry">Повторить загрузку</UiButton>
    </div>
    <template v-else-if="report">
      <template v-if="report.rows.length">
        <UiCard :padded="false">
          <template #header>
            <h3 class="text-base font-semibold text-gray-500">
              {{ selected.table }}
            </h3>
          </template>
          <UiTable
            :label="selected.table"
            table-class="seller-table"
            :min-width="products ? 'min-w-[36rem]' : 'min-w-[30rem]'"
          >
            <thead>
              <tr>
                <th scope="col" class="w-2/5">{{ selected.column }}</th>
                <th scope="col" class="w-1/5 text-right">Оплачено заказов</th>
                <th v-if="products" scope="col" class="w-1/6 text-right">
                  Количество
                </th>
                <th scope="col" class="text-right">Сумма продаж</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in report.rows"
                :key="row.id ?? JSON.stringify([row.name, row.sku])"
              >
                <th scope="row">
                  {{ row.name }}
                  <span
                    v-if="products && row.sku"
                    class="mt-1 block text-xs font-normal"
                  >
                    SKU {{ row.sku }}
                  </span>
                </th>
                <td class="text-right tabular-nums">
                  {{ counts.format(row.orders_count) }}
                </td>
                <td v-if="products" class="text-right tabular-nums">
                  {{
                    row.quantity === null ? '—' : counts.format(row.quantity)
                  }}
                </td>
                <td class="text-right tabular-nums">
                  {{ formatDashboardAmount(row.sales_amount) }}
                </td>
              </tr>
            </tbody>
          </UiTable>
        </UiCard>
        <UiPagination
          v-if="report.pagination.last_page > 1"
          :meta="report.pagination"
          :announce="false"
          @change="changePage"
        />
      </template>
      <UiEmptyState v-else label="В этом месяце нет оплаченных продаж." />
    </template>
  </div>
</template>
