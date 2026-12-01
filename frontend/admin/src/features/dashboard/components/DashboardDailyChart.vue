<script setup lang="ts">
import { computed, useId } from 'vue'
import UiCard from '../../../components/ui/UiCard.vue'

const props = defineProps<{
  title: string
  days: { date: string; value: number; label: string }[]
}>()
const titleId = useId()
const maxValue = computed(
  () => Math.max(0, ...props.days.map((day) => day.value)) || 1,
)
const date = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})
</script>

<template>
  <UiCard :aria-labelledby="titleId">
    <template #header>
      <h2 :id="titleId" class="text-base font-semibold text-gray-500">
        {{ title }}
      </h2>
    </template>
    <ul
      class="grid grid-cols-[auto_minmax(var(--admin-spacing-6),1fr)_fit-content(70%)] gap-x-3 gap-y-2"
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
            :style="{ width: `${(day.value / maxValue) * 100}%` }"
          />
        </div>
        <span
          class="min-w-12 text-right font-semibold tabular-nums wrap-anywhere"
        >
          {{ day.label }}
        </span>
      </li>
    </ul>
  </UiCard>
</template>
