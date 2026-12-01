<script setup lang="ts">
import { computed, ref } from 'vue'
import UiAlert from '../../../components/ui/UiAlert.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiCard from '../../../components/ui/UiCard.vue'
import UiEmptyState from '../../../components/ui/UiEmptyState.vue'
import UiLoadingState from '../../../components/ui/UiLoadingState.vue'
import UiMonthPicker from '../../../components/ui/UiMonthPicker.vue'
import UiTable from '../../../components/ui/UiTable.vue'
import { formatMonth } from '../../../utils/month'
import type { MonthlyReport } from '../types/dashboardAnalytics'
import { formatDashboardAmount } from '../utils/formatDashboardAmount'

const props = defineProps<{
  report: MonthlyReport | null
  loading: boolean
  error: string
}>()
const month = defineModel<string>({ required: true })
const emit = defineEmits<{ refresh: [] }>()
const heading = ref<HTMLHeadingElement | null>(null)
const counts = new Intl.NumberFormat('ru-RU')
const dates = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'medium',
  timeZone: 'UTC',
})
const dayLabels = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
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
const groups = computed(() => {
  if (!props.report) return []
  const { orders, paid_sales } = props.report
  return [
    {
      title: 'Заказы по дате создания',
      metrics: [
        { label: 'Всего заказов', value: counts.format(orders.total) },
        { label: 'Новые', value: counts.format(orders.new) },
        { label: 'Завершено', value: counts.format(orders.completed) },
        { label: 'Отменено', value: counts.format(orders.cancelled) },
      ],
    },
    {
      title: 'Продажи по дате оплаты',
      metrics: [
        {
          label: 'Оплачено заказов',
          value: counts.format(paid_sales.paid_orders),
        },
        {
          label: 'Сумма оплат',
          value: formatDashboardAmount(paid_sales.paid_amount),
        },
      ],
    },
  ]
})
const hasActivity = computed(
  () =>
    !!props.report &&
    (props.report.orders.total > 0 || props.report.paid_sales.paid_orders > 0),
)

function retry() {
  heading.value?.focus()
  emit('refresh')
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
          Отчёт за месяц
        </h2>
        <p v-if="dateRange" class="text-sm text-gray-500">
          {{ dateRange }} (мск)
        </p>
      </div>
      <UiMonthPicker
        v-model="month"
        :accessible-name="`Месяц отчёта: ${formatMonth(month)}`"
      />
    </div>
    <p role="status" class="sr-only">
      {{ hasActivity ? 'Отчёт обновлён.' : '' }}
    </p>
    <UiLoadingState v-if="loading" label="Загружаем отчёт…" />
    <div v-else-if="error" class="space-y-3">
      <UiAlert>{{ error }}</UiAlert>
      <UiButton variant="secondary" @click="retry">Повторить загрузку</UiButton>
    </div>
    <template v-else-if="report">
      <div class="grid gap-3 lg:grid-cols-2">
        <UiCard v-for="group in groups" :key="group.title">
          <h3 class="text-base font-semibold text-gray-500">
            {{ group.title }}
          </h3>
          <dl class="mt-4 grid grid-cols-2 gap-4">
            <div v-for="metric in group.metrics" :key="metric.label">
              <dt class="text-sm text-gray-500">{{ metric.label }}</dt>
              <dd
                class="mt-1 wrap-anywhere text-2xl font-bold tabular-nums text-gray-500"
              >
                {{ metric.value }}
              </dd>
            </div>
          </dl>
        </UiCard>
      </div>
      <UiCard v-if="hasActivity" :padded="false">
        <template #header>
          <h3 class="text-base font-semibold text-gray-500">
            Показатели по дням
          </h3>
        </template>
        <UiTable
          label="Показатели по дням"
          table-class="seller-table"
          min-width="min-w-[34rem]"
        >
          <thead>
            <tr>
              <th scope="col">Дата</th>
              <th scope="col" class="text-right">Создано заказов</th>
              <th scope="col" class="text-right">Оплачено заказов</th>
              <th scope="col" class="w-2/5 text-right">Сумма оплат</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="day in report.days" :key="day.date">
              <th scope="row">
                <time :datetime="day.date">{{
                  dayLabels.format(new Date(day.date))
                }}</time>
              </th>
              <td class="text-right tabular-nums">
                {{ counts.format(day.orders.total) }}
              </td>
              <td class="text-right tabular-nums">
                {{ counts.format(day.paid_sales.paid_orders) }}
              </td>
              <td class="text-right tabular-nums">
                {{ formatDashboardAmount(day.paid_sales.paid_amount) }}
              </td>
            </tr>
          </tbody>
        </UiTable>
      </UiCard>
      <UiEmptyState v-else label="В этом месяце нет заказов и оплат." />
    </template>
  </div>
</template>
