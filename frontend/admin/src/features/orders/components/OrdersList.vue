<script setup lang="ts">
import UiBadge from '../../../components/ui/UiBadge.vue'
import UiEmptyState from '../../../components/ui/UiEmptyState.vue'
import UiLoadingState from '../../../components/ui/UiLoadingState.vue'
import UiTable from '../../../components/ui/UiTable.vue'
import type { OrderSummary } from '../types/order.types'
import { orderStatusTone } from '../utils/orderStatusTone'
import { paymentStatusTone } from '../utils/paymentStatusTone'
import { formatPhone } from '../../../utils/phone'

defineProps<{
  orders: OrderSummary[]
  selectedId?: number
  loading: boolean
  date: (value: string | null) => string
  amount: (value: string | null) => string
  statusName: (code: string) => string
  paymentName: (code: string) => string
}>()
defineEmits<{ select: [order: OrderSummary] }>()
</script>

<template>
  <UiLoadingState
    v-if="loading"
    class="admin-container"
    label="Загрузка заказов…"
  />
  <UiEmptyState
    v-else-if="!orders.length"
    class="admin-container"
    label="Заказы не найдены."
  />
  <template v-else>
    <div class="admin-container divide-y divide-gray-100 md:hidden">
      <article
        v-for="order in orders"
        :key="order.id"
        :class="selectedId === order.id ? 'bg-primary-50' : ''"
        class="p-4"
      >
        <button
          type="button"
          class="w-full rounded-lg text-left admin-focus"
          :aria-label="`Открыть заказ ${order.order_number}`"
          :aria-current="selectedId === order.id ? 'true' : undefined"
          @click="$emit('select', order)"
        >
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div>
              <span class="block break-all font-semibold text-gray-500">{{
                order.order_number
              }}</span
              ><time
                v-if="order.created_at"
                class="mt-1 block text-xs text-gray-500"
                :datetime="order.created_at"
                >{{ date(order.created_at) }}</time
              >
              <span v-else class="mt-1 block text-xs text-gray-500">—</span>
            </div>
            <strong class="text-gray-500">{{
              amount(order.total_amount)
            }}</strong>
          </div>
          <div class="mt-3 flex flex-wrap gap-2">
            <UiBadge
              :tone="orderStatusTone(order.status)"
              class="whitespace-nowrap"
              >{{ statusName(order.status) }}</UiBadge
            ><UiBadge
              :tone="paymentStatusTone(order.payment_status)"
              class="whitespace-nowrap"
              >{{ paymentName(order.payment_status) }}</UiBadge
            >
          </div>
          <p class="mt-3 break-words text-sm font-medium text-gray-500">
            {{ order.customer.name }}
          </p>
          <p class="break-all text-xs text-gray-500">
            {{ formatPhone(order.customer.phone) }}
          </p>
          <p class="mt-3 break-words text-xs text-gray-500">
            Ответственный: {{ order.assignee?.name ?? 'Не назначен' }}
          </p>
        </button>
      </article>
    </div>
    <div class="admin-container min-w-0">
      <UiTable
        class="hidden md:block"
        min-width="min-w-[1200px]"
        table-class="seller-table"
        sticky-header="page"
        label="Список заказов"
        ><thead class="bg-gray-25 text-xs font-medium text-gray-500">
          <tr>
            <th scope="col" class="w-56 px-5 py-3">Заказ</th>
            <th scope="col" class="px-5 py-3">Клиент</th>
            <th scope="col" class="w-40 px-5 py-3">Статус</th>
            <th scope="col" class="w-36 px-5 py-3">Оплата</th>
            <th scope="col" class="w-36 text-right px-5 py-3">Сумма</th>
            <th scope="col" class="w-44 px-5 py-3">Ответственный</th>
            <th scope="col" class="w-44 px-5 py-3">Получено</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="order in orders"
            :key="order.id"
            class="cursor-pointer border-t border-gray-100 text-gray-500 hover:bg-primary-50"
            :class="selectedId === order.id ? 'bg-primary-50' : ''"
            @click="$emit('select', order)"
          >
            <td class="px-5 py-4">
              <button
                type="button"
                class="-m-2 rounded-lg p-2 text-left admin-focus"
                :aria-label="`Открыть заказ ${order.order_number}`"
                :aria-current="selectedId === order.id ? 'true' : undefined"
                @click.stop="$emit('select', order)"
              >
                <span class="block font-semibold text-gray-500">{{
                  order.order_number
                }}</span>
              </button>
            </td>
            <td class="px-5 py-4">
              <p class="font-medium text-gray-500">{{ order.customer.name }}</p>
              <p class="mt-1 text-xs text-gray-500">
                {{ formatPhone(order.customer.phone) }}
              </p>
            </td>
            <td class="px-5 py-4">
              <UiBadge
                :tone="orderStatusTone(order.status)"
                class="whitespace-nowrap"
                >{{ statusName(order.status) }}</UiBadge
              >
            </td>
            <td class="px-5 py-4 text-sm text-gray-500">
              <UiBadge
                :tone="paymentStatusTone(order.payment_status)"
                class="whitespace-nowrap"
                >{{ paymentName(order.payment_status) }}</UiBadge
              >
            </td>
            <td class="px-5 py-4 text-right font-semibold text-gray-500">
              {{ amount(order.total_amount) }}
            </td>
            <td class="px-5 py-4 text-sm text-gray-500">
              {{ order.assignee?.name ?? 'Не назначен' }}
            </td>
            <td class="px-5 py-4 text-sm text-gray-500">
              <time v-if="order.created_at" :datetime="order.created_at">
                {{ date(order.created_at) }}
              </time>
              <span v-else>—</span>
            </td>
          </tr>
        </tbody></UiTable
      >
    </div>
  </template>
</template>
