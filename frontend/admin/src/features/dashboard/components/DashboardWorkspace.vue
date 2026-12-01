<script setup lang="ts">
import { computed, useId } from 'vue'
import { useAuthStore } from '../../../stores/auth'
import AdminWorkspace from '../../../components/shared/AdminWorkspace.vue'
import PageHeader from '../../../components/shared/PageHeader.vue'
import UiAlert from '../../../components/ui/UiAlert.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiCard from '../../../components/ui/UiCard.vue'
import UiEmptyState from '../../../components/ui/UiEmptyState.vue'
import UiLoadingState from '../../../components/ui/UiLoadingState.vue'
import UiSegmentedControl from '../../../components/ui/UiSegmentedControl.vue'
import { useOrderDashboard } from '../composables/useOrderDashboard'
import OrderDashboardChart from './OrderDashboardChart.vue'

const auth = useAuthStore()
const canViewAnalytics = computed(() => auth.hasPermission('analytics.view'))
const { dashboard, error, loading, period, refresh } = useOrderDashboard(
  () => canViewAnalytics.value,
)
const periodId = useId()

const periods = [
  { value: 'day', label: 'Сегодня' },
  { value: 'week', label: 'Неделя' },
  { value: 'month', label: 'Месяц' },
] as const
const metrics = [
  { key: 'total', label: 'Всего заказов' },
  { key: 'new', label: 'Новые' },
  { key: 'completed', label: 'Завершено' },
  { key: 'cancelled', label: 'Отменено' },
] as const
const date = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'medium',
  timeZone: 'UTC',
})
const dateRange = computed(() =>
  dashboard.value
    ? date.formatRange(
        new Date(dashboard.value.start_date),
        new Date(dashboard.value.end_date),
      )
    : '',
)

function selectPeriod(value: string | number) {
  const selected = periods.find((option) => option.value === value)
  if (selected) period.value = selected.value
}

function retry() {
  document.getElementById(`${periodId}-${period.value}`)?.focus()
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
      У вас нет доступа к статистике заказов.
    </UiAlert>
    <section v-else aria-labelledby="order-dashboard-title" class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 id="order-dashboard-title" class="text-lg font-bold text-gray-500">
          Статистика заказов
        </h2>
        <UiSegmentedControl
          :model-value="period"
          :options="periods"
          :id-prefix="periodId"
          label="Период статистики"
          name="order-dashboard-period"
          hide-label
          fit-content
          @update:model-value="selectPeriod"
        />
      </div>

      <p class="sr-only" role="status">
        <template v-if="dashboard && dashboard.totals.total > 0">
          Статистика обновлена. Всего заказов:
          {{ dashboard.totals.total.toLocaleString('ru-RU') }}.
        </template>
      </p>
      <UiLoadingState v-if="loading" label="Загружаем статистику заказов…" />
      <div v-else-if="error" class="space-y-3">
        <UiAlert>{{ error }}</UiAlert>
        <UiButton variant="secondary" @click="retry"
          >Повторить загрузку</UiButton
        >
      </div>
      <template v-else-if="dashboard">
        <p class="text-sm text-gray-500">
          Дата создания · {{ dateRange }} (мск)
        </p>
        <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <UiCard v-for="metric in metrics" :key="metric.key">
            <h3 class="break-words text-sm font-semibold text-gray-500">
              {{ metric.label }}
            </h3>
            <p
              class="mt-2 break-words text-2xl font-bold tabular-nums text-gray-500 sm:text-3xl"
            >
              {{ dashboard.totals[metric.key].toLocaleString('ru-RU') }}
            </p>
          </UiCard>
        </div>
        <UiEmptyState
          v-if="dashboard.totals.total === 0"
          label="За этот период заказов нет."
        />
        <OrderDashboardChart v-else :days="dashboard.days" />
      </template>
    </section>
  </AdminWorkspace>
</template>
