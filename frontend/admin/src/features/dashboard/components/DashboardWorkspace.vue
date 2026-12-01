<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { useAuthStore } from '../../../stores/auth'
import AdminWorkspace from '../../../components/shared/AdminWorkspace.vue'
import PageHeader from '../../../components/shared/PageHeader.vue'
import UiAlert from '../../../components/ui/UiAlert.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiCard from '../../../components/ui/UiCard.vue'
import UiEmptyState from '../../../components/ui/UiEmptyState.vue'
import UiLoadingState from '../../../components/ui/UiLoadingState.vue'
import UiSegmentedControl from '../../../components/ui/UiSegmentedControl.vue'
import UiTabs from '../../../components/ui/UiTabs.vue'
import { formatMoney } from '../../../utils/formatMoney'
import { useDashboardAnalytics } from '../composables/useDashboardAnalytics'
import DashboardDailyChart from './DashboardDailyChart.vue'

const auth = useAuthStore()
const canViewAnalytics = computed(() => auth.hasPermission('analytics.view'))
const selectedTab = ref('orders')
const activeTab = computed(() =>
  selectedTab.value === 'paid-sales' ? 'paid-sales' : 'orders',
)
const { dashboard, error, loading, period, refresh } = useDashboardAnalytics(
  () => canViewAnalytics.value,
  () => activeTab.value,
)
const tabsId = useId()
const periodId = useId()

const tabs = [
  {
    value: 'orders',
    label: 'Статистика заказов',
    dateLabel: 'Дата создания',
    loadingLabel: 'Загружаем статистику заказов…',
    emptyLabel: 'За этот период заказов нет.',
    chartTitle: 'Заказы по дням',
  },
  {
    value: 'paid-sales',
    label: 'Оплаченные продажи',
    dateLabel: 'Дата оплаты',
    loadingLabel: 'Загружаем оплаченные продажи…',
    emptyLabel: 'За этот период оплаченных заказов нет.',
    chartTitle: 'Сумма оплат по дням',
  },
]
const periods = [
  { value: 'day', label: 'Сегодня' },
  { value: 'week', label: 'Неделя' },
  { value: 'month', label: 'Месяц' },
] as const
const orderMetrics = [
  { key: 'total', label: 'Всего заказов' },
  { key: 'new', label: 'Новые' },
  { key: 'completed', label: 'Завершено' },
  { key: 'cancelled', label: 'Отменено' },
] as const
const counts = new Intl.NumberFormat('ru-RU')
const dates = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'medium',
  timeZone: 'UTC',
})

function salesAmount(amount: string): string {
  return formatMoney(amount).replace(/[\u00a0\u202f](?=\d)/g, ' ')
}

const analytics = computed(() => {
  const result = dashboard.value
  if (!result) return null

  const dateRange = dates.formatRange(
    new Date(result.data.start_date),
    new Date(result.data.end_date),
  )
  if (result.tab === 'paid-sales') {
    const { totals, days } = result.data
    const amount = salesAmount(totals.paid_amount)
    return {
      dateRange,
      metrics: [
        { label: 'Сумма оплат', value: amount },
        { label: 'Оплачено заказов', value: counts.format(totals.paid_orders) },
      ],
      days: days.map((day) => ({
        date: day.date,
        value: Number(day.paid_amount),
        label: salesAmount(day.paid_amount),
      })),
      empty: totals.paid_orders === 0,
      announcement: `Статистика обновлена. Сумма оплат — ${amount}.`,
    }
  }

  const { totals, days } = result.data
  return {
    dateRange,
    metrics: orderMetrics.map(({ key, label }) => ({
      label,
      value: counts.format(totals[key]),
    })),
    days: days.map((day) => ({
      date: day.date,
      value: day.total,
      label: counts.format(day.total),
    })),
    empty: totals.total === 0,
    announcement: `Статистика обновлена. Всего заказов — ${counts.format(totals.total)}.`,
  }
})

function selectPeriod(value: string | number) {
  const selected = periods.find((option) => option.value === value)
  if (selected) period.value = selected.value
}

function retry() {
  document
    .getElementById(`${periodId}-${activeTab.value}-${period.value}`)
    ?.focus()
  void refresh()
}
</script>

<template>
  <AdminWorkspace mode="overview">
    <PageHeader class="mb-7" title="Обзор магазина">
      <template v-if="auth.hasPermission('orders.view')" #actions>
        <RouterLink
          :to="{ name: 'orders' }"
          class="admin-focus inline-flex min-h-[var(--admin-control-height-md)] items-center rounded-lg text-sm font-semibold text-primary-500"
        >
          Все заказы
        </RouterLink>
      </template>
    </PageHeader>

    <UiAlert v-if="!canViewAnalytics" tone="info" live="polite">
      У вас нет доступа к аналитике.
    </UiAlert>
    <div v-else class="space-y-4">
      <UiTabs
        :id="tabsId"
        v-model="selectedTab"
        label="Аналитика"
        :items="tabs"
      />
      <section
        v-for="tab in tabs"
        v-show="activeTab === tab.value"
        :id="`${tabsId}-${tab.value}-panel`"
        :key="tab.value"
        class="admin-focus space-y-4 rounded-lg"
        role="tabpanel"
        :aria-labelledby="`${tabsId}-${tab.value}`"
        tabindex="0"
      >
        <template v-if="activeTab === tab.value">
          <div
            class="flex flex-col items-start gap-3 sm:flex-row sm:items-center"
          >
            <p
              v-if="analytics"
              class="order-2 text-sm text-gray-500 sm:order-none"
            >
              {{ tab.dateLabel }} · {{ analytics.dateRange }} (мск)
            </p>
            <UiSegmentedControl
              class="ml-auto"
              :model-value="period"
              :options="periods"
              :id-prefix="`${periodId}-${tab.value}`"
              label="Период статистики"
              name="dashboard-period"
              hide-label
              fit-content
              @update:model-value="selectPeriod"
            />
          </div>

          <p class="sr-only" role="status">
            {{ analytics && !analytics.empty ? analytics.announcement : '' }}
          </p>
          <UiLoadingState v-if="loading" :label="tab.loadingLabel" />
          <div v-else-if="error" class="space-y-3">
            <UiAlert>{{ error }}</UiAlert>
            <UiButton variant="secondary" @click="retry">
              Повторить загрузку
            </UiButton>
          </div>
          <template v-else-if="analytics">
            <div
              class="grid gap-3"
              :class="
                activeTab === 'orders'
                  ? 'grid-cols-2 lg:grid-cols-4'
                  : 'sm:grid-cols-2'
              "
            >
              <UiCard v-for="metric in analytics.metrics" :key="metric.label">
                <h2 class="wrap-anywhere text-sm font-semibold text-gray-500">
                  {{ metric.label }}
                </h2>
                <p
                  class="mt-2 wrap-anywhere text-2xl font-bold tabular-nums text-gray-500 sm:text-3xl"
                >
                  {{ metric.value }}
                </p>
              </UiCard>
            </div>
            <UiEmptyState v-if="analytics.empty" :label="tab.emptyLabel" />
            <DashboardDailyChart
              v-else
              :title="tab.chartTitle"
              :days="analytics.days"
            />
          </template>
        </template>
      </section>
    </div>
  </AdminWorkspace>
</template>
