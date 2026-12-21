<script setup lang="ts">
// Source-of-truth dialog primitive.
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  registerNotificationDialog,
  unregisterNotificationDialog,
} from '../../composables/useNotificationContext'

const props = withDefaults(
  defineProps<{
    open: boolean
    labelledby: string
    describedby?: string
    closeDisabled?: boolean
    suspended?: boolean
    overlayClass?: string
    panelClass?: string
    transitionName?: string
  }>(),
  {
    describedby: undefined,
    closeDisabled: false,
    suspended: false,
    overlayClass: 'z-50 grid place-items-center p-4',
    panelClass: '',
    transitionName: undefined,
  },
)

const emit = defineEmits<{ close: [] }>()
const panel = ref<HTMLElement | null>(null)
const notificationOwner = Symbol('dialog')
watch(
  [() => props.open, () => props.suspended, panel],
  () => {
    if (props.open && !props.suspended && panel.value)
      registerNotificationDialog(notificationOwner, panel.value)
    else unregisterNotificationDialog(notificationOwner)
  },
  { flush: 'post' },
)
let opener: HTMLElement | null = null
let backdropPointerId: number | null = null

const focusableSelector = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

function focusableElements(): HTMLElement[] {
  const roots = [
    panel.value,
    ...Array.from(
      document.querySelectorAll<HTMLElement>('[data-floating-select-menu]'),
    ),
    ...Array.from(
      document.querySelectorAll<HTMLElement>('[data-floating-notifications]'),
    ),
  ].filter((element): element is HTMLElement => element !== null)
  return Array.from(
    new Set(
      roots.flatMap((root) =>
        Array.from(root.querySelectorAll<HTMLElement>(focusableSelector)),
      ),
    ),
  ).filter(
    (element) =>
      !element.matches(':disabled') &&
      element.tabIndex >= 0 &&
      element.getClientRects().length > 0,
  )
}

function requestClose(): void {
  if (!props.closeDisabled && !props.suspended) emit('close')
}

function handleBackdropPointerDown(event: PointerEvent): void {
  backdropPointerId =
    event.target === event.currentTarget && event.button === 0
      ? event.pointerId
      : null
}

function handleBackdropPointerUp(event: PointerEvent): void {
  const shouldClose =
    backdropPointerId === event.pointerId &&
    event.target === event.currentTarget
  backdropPointerId = null
  if (shouldClose) requestClose()
}

function resetBackdropPointer(): void {
  backdropPointerId = null
}

function handleKeydown(event: KeyboardEvent): void {
  if (!props.open || event.defaultPrevented) return
  if (props.suspended) return
  if (event.key === 'Escape') {
    if (
      (globalThis.CSS?.supports?.('selector(:popover-open)') &&
        panel.value?.querySelector(':popover-open')) ||
      (event.target instanceof Element &&
        event.target.closest(
          '[data-notification], [data-floating-select-menu]',
        ))
    )
      return
    event.preventDefault()
    requestClose()
    return
  }
  if (event.key !== 'Tab') return
  const elements = focusableElements()
  if (!elements.length) {
    event.preventDefault()
    panel.value?.focus()
    return
  }
  const first = elements[0]
  const last = elements[elements.length - 1]
  const focused = document.activeElement
  // Dialog headings may receive initial focus without joining the tab order.
  const focusedOutsideTabOrder =
    panel.value?.contains(focused) &&
    !elements.some((element) => element === focused)
  if (event.shiftKey && (focused === first || focusedOutsideTabOrder)) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && focused === last) {
    event.preventDefault()
    first.focus()
  }
}

watch(
  () => props.open,
  async (open) => {
    if (open) {
      opener =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null
      await nextTick()
      const initial =
        panel.value?.querySelector<HTMLElement>('[data-autofocus]') ??
        focusableElements()[0] ??
        panel.value
      initial?.focus({ preventScroll: true })
    } else if (opener) {
      await nextTick()
      if (opener.isConnected) opener.focus()
      opener = null
    }
  },
  { flush: 'post' },
)

onBeforeUnmount(() => {
  unregisterNotificationDialog(notificationOwner)
  document.removeEventListener('keydown', handleKeydown, true)
  if (opener?.isConnected) opener.focus()
})

onMounted(() => {
  document.addEventListener('keydown', handleKeydown, true)
})
</script>

<template>
  <Transition :name="transitionName" :css="Boolean(transitionName)">
    <div
      v-if="open"
      class="admin-dialog-overlay fixed inset-0"
      :class="overlayClass"
      :aria-hidden="suspended ? 'true' : undefined"
      :inert="suspended ? true : undefined"
      @pointerdown="handleBackdropPointerDown"
      @pointerup="handleBackdropPointerUp"
      @pointercancel="resetBackdropPointer"
      @keydown="handleKeydown"
    >
      <section
        ref="panel"
        class="admin-dialog-content"
        :class="panelClass"
        :role="suspended ? undefined : 'dialog'"
        :aria-modal="suspended ? undefined : 'true'"
        :aria-labelledby="suspended ? undefined : labelledby"
        :aria-describedby="suspended ? undefined : describedby"
        tabindex="-1"
      >
        <slot />
      </section>
    </div>
  </Transition>
</template>
