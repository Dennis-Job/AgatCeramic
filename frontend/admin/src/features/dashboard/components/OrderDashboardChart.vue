<script setup lang="ts">
import { computed } from 'vue'
import UiCard from '../../../components/ui/UiCard.vue'
import type { OrderDashboardDay } from '../types/orderDashboard'

const props = defineProps<{ days: OrderDashboardDay[] }>()
const maxOrders = computed(() =>
  Math.max(1, ...props.days.map((day) => day.total)),
)
const date = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})
</script>

<template>
  <UiCard aria-labelledby="order-dashboard-by-day">
    <template #header>
      <h3
        id="order-dashboard-by-day"
        class="text-base font-semibold text-gray-500"
      >
        Заказы по дням
      </h3>
    </template>
    <ul
      class="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-3 gap-y-2"
      role="list"
    >
      <li
        v-for="day in days"
        :key="day.date"
        class="col-span-full grid grid-cols-subgrid items-center text-sm text-gray-500"
      >
        <time class="min-w-16" :datetime="day.date">{{
          date.format(new Date(day.date))
        }}</time>
        <div
          class="h-2.5 self-center overflow-hidden rounded-full bg-gray-100"
          aria-hidden="true"
        >
          <div
            class="h-full rounded-full bg-primary-500"
            :style="{ width: `${(day.total / maxOrders) * 100}%` }"
          />
        </div>
        <span class="min-w-12 text-right font-semibold tabular-nums">
          {{ day.total.toLocaleString('ru-RU') }}
        </span>
      </li>
    </ul>
  </UiCard>
</template>
