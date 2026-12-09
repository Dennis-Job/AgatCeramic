import { computed, ref, type Ref } from 'vue'
import { updateOrderPayment } from '../services/orders'
import type { Order, PaymentForm } from '../types/order.types'

export const orderPaymentOptions = [
  { label: 'Все оплаты', value: '' },
  { label: 'Не оплачено', value: 'not_paid' },
  { label: 'Ожидает оплаты', value: 'pending' },
  { label: 'Оплачено', value: 'paid' },
  { label: 'Частично оплачено', value: 'partially_paid' },
  { label: 'Возврат', value: 'refunded' },
]

type PaymentSubmission = {
  draft: PaymentForm
  payload: Parameters<typeof updateOrderPayment>[1]
}

// datetime-local uses the device's wall clock, while the API uses an instant.
function paymentDateInput(date: Date): string {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 19)
}

function paymentValues(order?: Order): PaymentForm {
  return {
    payment_status: order?.payment_status ?? 'not_paid',
    payment_amount: order?.payment_amount ?? '',
    payment_method: order?.payment_method ?? '',
    payment_reference: order?.payment_reference ?? '',
    paid_at: order?.paid_at ? paymentDateInput(new Date(order.paid_at)) : '',
  }
}

function samePayment(first: PaymentForm, second: PaymentForm): boolean {
  return (
    first.payment_status === second.payment_status &&
    first.payment_amount === second.payment_amount &&
    first.payment_method === second.payment_method &&
    first.payment_reference === second.payment_reference &&
    first.paid_at === second.paid_at
  )
}

export function useOrderPayment(selected: Readonly<Ref<Order | null>>) {
  const paymentForm = ref(paymentValues())
  let savedDraft: PaymentForm | undefined
  const paymentRequiresDate = computed(
    () => !['not_paid', 'pending'].includes(paymentForm.value.payment_status),
  )
  const dirty = computed(
    () =>
      !!selected.value &&
      !samePayment(paymentForm.value, paymentValues(selected.value)),
  )

  function reset(): void {
    savedDraft = undefined
    paymentForm.value = paymentValues()
  }

  function syncDraft(order: Order, previousOrder: Order | null): void {
    // If a write succeeded before a failed refresh, compare against the submitted draft.
    if (
      !previousOrder ||
      samePayment(paymentForm.value, savedDraft ?? paymentValues(previousOrder))
    )
      paymentForm.value = paymentValues(order)
    savedDraft = undefined
  }

  function changePaymentStatus(status: string): void {
    if (status === paymentForm.value.payment_status) return
    paymentForm.value.payment_status = status
    const order = selected.value
    paymentForm.value.paid_at = paymentRequiresDate.value
      ? status === order?.payment_status && order.paid_at
        ? paymentValues(order).paid_at
        : paymentDateInput(new Date())
      : ''
  }

  function prepareSubmission(order: Order): PaymentSubmission | string {
    const { paid_at, ...payment } = paymentForm.value
    const draft = { ...payment, paid_at }
    if (!paymentRequiresDate.value)
      return { draft, payload: { payment_status: payment.payment_status } }

    const date = new Date(
      order.paid_at && paid_at === paymentValues(order).paid_at
        ? order.paid_at
        : paid_at,
    )
    if (
      !Number.isFinite(date.getTime()) ||
      !paymentDateInput(date).startsWith(paid_at) ||
      date.getTime() > Date.now()
    )
      return 'Укажите дату и время операции. Они не могут быть в будущем.'

    return { draft, payload: { ...payment, paid_at: date.toISOString() } }
  }

  async function save(
    id: number,
    submission: PaymentSubmission,
    isCurrent: () => boolean,
  ): Promise<void> {
    await updateOrderPayment(id, submission.payload)
    if (isCurrent()) savedDraft = submission.draft
  }

  return {
    paymentForm,
    paymentRequiresDate,
    dirty,
    reset,
    syncDraft,
    changePaymentStatus,
    prepareSubmission,
    save,
  }
}
