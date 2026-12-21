<script setup lang="ts">
import { Clock } from '@lucide/vue'
import { nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import UiButton from './UiButton.vue'
import UiField from './UiField.vue'
import UiInput from './UiInput.vue'

const props = defineProps<{
  modelValue: string
  label: string
  accessibleName: string
  required?: boolean
  disabled?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const timePattern = '(?:[01][0-9]|2[0-3]):?[0-5][0-9]'
const isTime = new RegExp(`^${timePattern}$`)
const draft = ref(props.modelValue)
const popoverId = useId()
const field = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)
const panel = ref<HTMLElement | null>(null)
const isOpen = ref(false)
const parts = [
  { key: 'hours', label: 'Часы', count: 24 },
  { key: 'minutes', label: 'Минуты', count: 60 },
] as const
const selection = ref({ hours: '00', minutes: '00' })
let positioning: AbortController | undefined

watch(
  () => props.modelValue,
  (value) => {
    if (canonicalTime(draft.value) !== value) draft.value = value
  },
)
watch(
  () => props.disabled,
  (disabled) => {
    if (disabled) panel.value?.hidePopover?.()
  },
)
onBeforeUnmount(() => positioning?.abort())

function canonicalTime(value: string): string {
  return value.replace(/^([0-9]{2})([0-9]{2})$/, '$1:$2')
}

function updateTime(value: string): void {
  draft.value = value
  if (!value || isTime.test(value))
    emit('update:modelValue', canonicalTime(value))
}

function prepareSelection(event: ToggleEvent): void {
  isOpen.value = event.newState === 'open'
  if (!isOpen.value) return
  panel.value?.style.removeProperty('visibility')
  const [hours, minutes] = canonicalTime(
    isTime.test(draft.value) ? draft.value : props.modelValue,
  ).split(':')
  selection.value = { hours: hours || '00', minutes: minutes || '00' }
}

function positionPanel(event?: Event): void {
  if (!panel.value || !field.value) return
  const menu = panel.value
  if (event?.target instanceof Node && menu.contains(event.target)) return

  const anchor = field.value.getBoundingClientRect()
  const { width, height: currentHeight } = menu.getBoundingClientRect()
  const options = menu.querySelector<HTMLElement>('[data-time-options]')
  const preferredHeight = options
    ? currentHeight +
      parseFloat(getComputedStyle(options).maxHeight) -
      options.offsetHeight
    : currentHeight
  const styles = getComputedStyle(menu)
  const gutter = parseFloat(styles.scrollPaddingTop)
  const gap = parseFloat(styles.scrollMarginTop)
  const below = window.innerHeight - anchor.bottom - gap - gutter
  const above = anchor.top - gap - gutter
  const flip = below < preferredHeight && above > below
  const height = Math.min(preferredHeight, Math.max(112, flip ? above : below))

  menu.style.maxHeight = `${height}px`
  menu.style.left = `${Math.max(gutter, Math.min(anchor.left, window.innerWidth - width - gutter))}px`
  menu.style.top = `${Math.max(gutter, Math.min(flip ? anchor.top - gap - height : anchor.bottom + gap, window.innerHeight - height - gutter))}px`
  menu.style.visibility = 'visible'
}

async function handleToggle(event: ToggleEvent): Promise<void> {
  positioning?.abort()
  if (event.newState !== 'open' || !panel.value) return
  positioning = new AbortController()
  const { signal } = positioning
  window.addEventListener('resize', positionPanel, { signal })
  window.addEventListener('scroll', positionPanel, { capture: true, signal })
  await nextTick()
  if (signal.aborted || !panel.value) return
  positionPanel()
  if (trigger.value) {
    const observer = new IntersectionObserver(([entry]) => {
      if (!signal.aborted && entry && !entry.isIntersecting)
        panel.value?.hidePopover()
    })
    observer.observe(trigger.value)
    signal.addEventListener('abort', () => observer.disconnect(), {
      once: true,
    })
  }
  for (const option of panel.value.querySelectorAll<HTMLInputElement>(
    'input:checked',
  )) {
    const list = option.closest<HTMLElement>('[data-time-options]')
    const row = option.parentElement
    if (list && row)
      list.scrollTop =
        row.offsetTop - list.clientHeight / 2 + row.offsetHeight / 2
  }
}

function closePanel(): void {
  panel.value?.hidePopover()
  trigger.value?.focus({ preventScroll: true })
}

function confirmSelection(): void {
  updateTime(`${selection.value.hours}:${selection.value.minutes}`)
  closePanel()
}

function closeOnFocusLeave(event: FocusEvent): void {
  const next = event.relatedTarget
  if (
    next instanceof Node &&
    next !== trigger.value &&
    !panel.value?.contains(next)
  )
    panel.value?.hidePopover()
}
</script>

<template>
  <div ref="field" class="min-w-0">
    <UiField :label="label" :required="required">
      <UiInput
        :model-value="draft"
        :aria-label="accessibleName"
        :required="required"
        :disabled="disabled"
        :pattern="timePattern"
        maxlength="5"
        size="5"
        placeholder="ЧЧ:ММ"
        @update:model-value="updateTime"
        @blur="draft = canonicalTime(draft)"
      >
        <template #actions>
          <button
            ref="trigger"
            class="time-trigger grid h-5 w-5 shrink-0 place-items-center rounded text-gray-500 transition hover:bg-primary-100 admin-focus disabled:cursor-not-allowed disabled:hover:bg-transparent"
            type="button"
            :popovertarget="popoverId"
            :aria-label="`Выбрать время: ${accessibleName}`"
            :disabled="disabled"
          >
            <Clock :size="16" aria-hidden="true" />
          </button>
        </template>
      </UiInput>
    </UiField>
    <section
      :id="popoverId"
      ref="panel"
      popover="auto"
      class="time-panel rounded-xl border border-gray-200 bg-white p-3 shadow-dropdown"
      :aria-label="`Выбор времени: ${accessibleName}`"
      @beforetoggle="prepareSelection"
      @toggle="handleToggle"
      @focusout="closeOnFocusLeave"
      @keydown.esc.stop.prevent="closePanel"
    >
      <div v-if="isOpen" class="grid min-h-0 grid-cols-2 gap-3">
        <fieldset
          v-for="part in parts"
          :key="part.key"
          class="flex min-h-0 min-w-0 flex-col"
        >
          <legend class="px-1 text-xs font-medium text-gray-500">
            {{ part.label }}
          </legend>
          <div
            data-time-options
            class="relative mt-1 min-h-0 max-h-[clamp(5rem,26dvh,9rem)] space-y-1 overflow-y-auto overscroll-contain p-1"
          >
            <label
              v-for="index in part.count"
              :key="index"
              class="relative block"
            >
              <input
                v-model="selection[part.key]"
                type="radio"
                :name="`${popoverId}-${part.key}`"
                :value="String(index - 1).padStart(2, '0')"
                class="peer absolute inset-0 h-full w-full cursor-pointer opacity-0"
                @keydown.enter.prevent="confirmSelection"
              />
              <span
                class="time-option grid h-8 place-items-center rounded-lg text-sm font-medium tabular-nums text-gray-500 transition peer-hover:bg-primary-50 peer-hover:text-primary-500 peer-checked:bg-primary-600 peer-checked:text-white peer-checked:peer-hover:bg-primary-700 peer-checked:peer-hover:text-white peer-focus-visible:outline peer-focus-visible:outline-[var(--admin-focus-color)]"
              >
                {{ String(index - 1).padStart(2, '0') }}
              </span>
            </label>
          </div>
        </fieldset>
      </div>
      <UiButton
        v-if="isOpen"
        class="mt-3 w-full shrink-0"
        type="button"
        size="sm"
        @click="confirmSelection"
      >
        Применить
      </UiButton>
    </section>
  </div>
</template>

<style scoped>
.time-panel {
  position: fixed;
  visibility: hidden;
  inset: auto;
  margin: 0;
  width: min(
    var(--admin-popover-column-width),
    calc(100vw - var(--admin-spacing-4) * 2)
  );
  max-height: calc(100dvh - var(--admin-spacing-4) * 2);
  overflow: auto;
  scroll-padding-top: var(--admin-spacing-4);
  scroll-margin-top: var(--admin-spacing-2);
}

.time-panel:popover-open {
  display: flex;
  flex-direction: column;
}

@media (forced-colors: active) {
  input:checked + .time-option {
    forced-color-adjust: none;
    background: Highlight;
    color: HighlightText;
  }
}

@supports not selector(:popover-open) {
  .time-trigger,
  .time-panel {
    display: none;
  }
}
</style>
