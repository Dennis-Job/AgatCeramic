<script setup lang="ts">
import UiNotification from '../../../components/ui/UiNotification.vue'
import { X } from '@lucide/vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiCheckbox from '../../../components/ui/UiCheckbox.vue'
import UiDialog from '../../../components/ui/UiDialog.vue'
import UiDialogFooter from '../../../components/ui/UiDialogFooter.vue'
import UiField from '../../../components/ui/UiField.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import type { WorkingHour } from '../types/store.types'

defineProps<{
  open: boolean
  storeName: string
  busy: boolean
  error: string
  hours: WorkingHour[]
}>()
const emit = defineEmits<{ close: []; submit: [] }>()
const dayNames = [
  'Понедельник',
  'Вторник',
  'Среда',
  'Четверг',
  'Пятница',
  'Суббота',
  'Воскресенье',
]

function setClosed(day: WorkingHour, closed: boolean): void {
  day.is_closed = closed
  day.opens_at = closed ? null : '09:00'
  day.closes_at = closed ? null : '18:00'
}
</script>

<template>
  <UiDialog
    :open="open"
    labelledby="hours-dialog-title"
    describedby="hours-dialog-store-name"
    :close-disabled="busy"
    panel-class="w-full max-w-2xl"
    @close="emit('close')"
  >
    <form
      class="flex max-h-[90dvh] w-full flex-col overflow-hidden"
      @submit.prevent="emit('submit')"
    >
      <div class="flex shrink-0 items-start justify-between gap-3">
        <h2 id="hours-dialog-title" class="text-lg font-bold">Часы работы</h2>
        <UiButton
          type="button"
          variant="surface"
          size="sm"
          aria-label="Закрыть часы работы"
          :disabled="busy"
          @click="emit('close')"
          ><X :size="20" aria-hidden="true"
        /></UiButton>
      </div>
      <div
        class="-m-[var(--admin-focus-halo-width)] min-h-0 overflow-y-auto overscroll-contain p-[var(--admin-focus-halo-width)]"
      >
        <UiNotification v-if="error">{{ error }}</UiNotification>
        <p
          id="hours-dialog-store-name"
          class="break-words text-sm text-gray-500"
        >
          {{ storeName }}
        </p>
        <div class="mt-6 space-y-3">
          <div
            v-for="day in hours"
            :key="day.weekday"
            class="admin-panel--inset grid gap-3 p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
          >
            <div class="min-w-0">
              <p class="font-medium">{{ dayNames[day.weekday - 1] }}</p>
              <UiCheckbox
                class="mt-2"
                mode="boolean"
                :checked="day.is_closed"
                :disabled="busy"
                :accessible-name="`${dayNames[day.weekday - 1]} — выходной`"
                @update:checked="setClosed(day, $event)"
                >Выходной</UiCheckbox
              >
            </div>
            <div
              v-if="!day.is_closed"
              class="grid gap-2 min-[400px]:grid-cols-2"
            >
              <UiField label="Открытие" required>
                <UiInput
                  :model-value="day.opens_at ?? ''"
                  type="time"
                  required
                  :disabled="busy"
                  :aria-label="`${dayNames[day.weekday - 1]} — открытие`"
                  @update:model-value="day.opens_at = $event"
                />
              </UiField>
              <UiField label="Закрытие" required>
                <UiInput
                  :model-value="day.closes_at ?? ''"
                  type="time"
                  required
                  :disabled="busy"
                  :aria-label="`${dayNames[day.weekday - 1]} — закрытие`"
                  @update:model-value="day.closes_at = $event"
                />
              </UiField>
            </div>
          </div>
        </div>
      </div>
      <UiDialogFooter class="working-hours-dialog-footer">
        <div class="flex shrink-0 items-center gap-3">
          <UiButton
            type="button"
            variant="secondary"
            :disabled="busy"
            @click="emit('close')"
            >Отмена</UiButton
          >
          <UiButton aria-label="Сохранить часы работы" :loading="busy">
            Сохранить
          </UiButton>
        </div>
      </UiDialogFooter>
    </form>
  </UiDialog>
</template>

<style scoped>
.working-hours-dialog-footer {
  position: static;
}
</style>
