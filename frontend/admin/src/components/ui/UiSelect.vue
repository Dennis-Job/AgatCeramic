<script setup lang="ts">
// Source-of-truth select primitive.
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onBeforeUpdate,
  onUpdated,
  ref,
  useId,
  watch,
} from 'vue'
import { Check, ChevronDown, X } from '@lucide/vue'

type SelectOption = { label: string; value: string }

const props = withDefaults(
  defineProps<{
    modelValue: string
    options: SelectOption[]
    placeholder?: string
    accessibleName: string
    descriptionId?: string
    searchable?: boolean
    searchPlaceholder?: string
    searchMaxLength?: number
    remoteSearch?: boolean
    searchStatus?: string
    clearable?: boolean
    teleportMenu?: boolean
    disabled?: boolean
  }>(),
  {
    placeholder: 'Выберите значение',
    descriptionId: '',
    searchable: false,
    searchPlaceholder: 'Начните вводить для поиска',
    searchMaxLength: undefined,
    searchStatus: '',
    clearable: false,
    teleportMenu: false,
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
  change: [value: string]
  search: [query: string]
}>()
const isOpen = ref(false)
const root = ref<HTMLElement | null>(null)
const triggerButton = ref<HTMLButtonElement | null>(null)
const menu = ref<HTMLElement | null>(null)
const menuStyle = ref<Record<string, string>>({})
const search = ref('')
const searchInput = ref<HTMLInputElement | null>(null)
const menuFooter = ref<HTMLElement | null>(null)
const menuId = useId()
const selectedDescriptionId = useId()
const describedBy = computed(() =>
  [selectedDescriptionId, props.descriptionId].filter(Boolean).join(' '),
)
const isWithinDialog = computed(() =>
  Boolean(root.value?.closest('.admin-dialog-content')),
)
const selectedLabel = computed(
  () =>
    props.options.find((option) => option.value === props.modelValue)?.label ??
    props.placeholder,
)
const filteredOptions = computed(() => {
  const query = search.value.trim().toLocaleLowerCase('ru')

  return props.remoteSearch || query === ''
    ? props.options
    : props.options.filter((option) =>
        option.label.toLocaleLowerCase('ru').includes(query),
      )
})

function toggle(): void {
  if (props.disabled) return
  isOpen.value = !isOpen.value
  if (isOpen.value) {
    search.value = ''
    void nextTick(() => {
      updateMenuPosition()
      if (props.searchable) searchInput.value?.focus()
      else focusInitialOption()
    })
  }
}

watch([isOpen, search], ([open, query]) => {
  if (open && props.remoteSearch) emit('search', query)
})

let focusedFooter: Element | null = null
let previousOptionCount = 0
onBeforeUpdate(() => {
  focusedFooter = menuFooter.value?.contains(document.activeElement)
    ? document.activeElement
    : null
  if (focusedFooter) previousOptionCount = optionButtons().length
})
onUpdated(() => {
  if (!focusedFooter || !isOpen.value) return
  const firstAdded = optionButtons()[previousOptionCount]
  if (firstAdded) firstAdded.focus()
  else if (!focusedFooter.isConnected) searchInput.value?.focus()
})

function optionButtons(): HTMLButtonElement[] {
  return Array.from(
    menu.value?.querySelectorAll<HTMLButtonElement>('[data-select-option]') ??
      [],
  )
}

function focusInitialOption(): void {
  const buttons = optionButtons()
  const selected = buttons.find(
    (button) => button.dataset.value === props.modelValue,
  )
  const initial = selected ?? buttons[0]
  initial?.focus()
}

function handleMenuKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.stopPropagation()
    event.preventDefault()
    closeAndFocus()
    return
  }

  const buttons = optionButtons()
  const currentIndex = buttons.indexOf(
    document.activeElement as HTMLButtonElement,
  )
  let nextIndex: number | null = null
  if (event.key === 'ArrowDown')
    nextIndex = Math.min(currentIndex + 1, buttons.length - 1)
  if (event.key === 'ArrowUp') nextIndex = Math.max(currentIndex - 1, 0)
  if (event.key === 'Home') nextIndex = 0
  if (event.key === 'End') nextIndex = buttons.length - 1
  if (nextIndex === null || nextIndex < 0) return

  event.preventDefault()
  buttons[nextIndex]?.focus()
}

function handleRootEscape(event: KeyboardEvent): void {
  if (!isOpen.value) return
  event.stopPropagation()
  event.preventDefault()
  closeAndFocus()
}

function updateMenuPosition(): void {
  if (!props.teleportMenu || !isOpen.value || !triggerButton.value) return

  const rect = triggerButton.value.getBoundingClientRect()
  const gap = 6
  const preferredHeight = Math.min(menu.value?.scrollHeight ?? 264, 264)
  const availableBelow = window.innerHeight - rect.bottom - gap
  const availableAbove = rect.top - gap
  const placeAbove =
    availableBelow < Math.min(preferredHeight, 160) &&
    availableAbove > availableBelow
  const availableHeight = Math.max(
    1,
    Math.min(264, placeAbove ? availableAbove : availableBelow),
  )

  menuStyle.value = {
    left: `${rect.left}px`,
    width: `${rect.width}px`,
    maxHeight: `${availableHeight}px`,
    ...(placeAbove
      ? { bottom: `${window.innerHeight - rect.top + gap}px` }
      : { top: `${rect.bottom + gap}px` }),
  }
}

function select(value: string): void {
  if (props.disabled) return
  emit('update:modelValue', value)
  emit('change', value)
  isOpen.value = false
  search.value = ''
  void nextTick(() => triggerButton.value?.focus())
}

function closeAndFocus(): void {
  isOpen.value = false
  search.value = ''
  void nextTick(() => triggerButton.value?.focus())
}

function clear(): void {
  if (props.disabled) return
  emit('update:modelValue', '')
  emit('change', '')
  isOpen.value = false
  search.value = ''
  void nextTick(() => triggerButton.value?.focus())
}

function closeOnOutsideClick(event: MouseEvent): void {
  const target = event.target as Node
  if (
    root.value &&
    !root.value.contains(target) &&
    !menu.value?.contains(target)
  )
    isOpen.value = false
}

document.addEventListener('click', closeOnOutsideClick)
window.addEventListener('resize', updateMenuPosition)
document.addEventListener('scroll', updateMenuPosition, true)
watch(
  () => props.disabled,
  (disabled) => {
    if (!disabled) return
    isOpen.value = false
    search.value = ''
  },
)
onBeforeUnmount(() => {
  document.removeEventListener('click', closeOnOutsideClick)
  window.removeEventListener('resize', updateMenuPosition)
  document.removeEventListener('scroll', updateMenuPosition, true)
})
</script>

<template>
  <div
    ref="root"
    class="relative w-full min-w-0"
    @keydown.escape="handleRootEscape"
  >
    <span :id="selectedDescriptionId" class="sr-only"
      >Текущее значение: {{ selectedLabel }}</span
    >
    <button
      ref="triggerButton"
      type="button"
      class="flex min-h-[var(--admin-control-height-md)] w-full items-center justify-between gap-3 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-left text-sm font-medium text-gray-500 shadow-input outline-none transition hover:bg-primary-50 disabled:hover:bg-gray-50 hover:border-primary-200 admin-control-focus disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-50 disabled:text-gray-500 disabled:hover:border-gray-200"
      :aria-expanded="isOpen"
      :aria-controls="isOpen ? menuId : undefined"
      :aria-label="accessibleName"
      :aria-describedby="describedBy"
      :disabled="disabled"
      @click="toggle"
    >
      <span class="min-w-0 flex-1 truncate">{{ selectedLabel }}</span>
      <span class="flex shrink-0 items-center gap-2">
        <span
          v-if="clearable && modelValue"
          class="h-5 w-5"
          aria-hidden="true"
        />
        <ChevronDown
          :size="18"
          class="text-gray-500 transition-transform"
          :class="{ 'rotate-180': isOpen }"
        />
      </span>
    </button>
    <button
      v-if="clearable && modelValue"
      type="button"
      class="absolute right-9 top-1/2 z-10 grid h-6 w-6 -translate-y-1/2 place-items-center rounded text-gray-500 transition hover:bg-primary-100 hover:text-gray-500 admin-focus disabled:cursor-not-allowed disabled:bg-transparent disabled:text-gray-500 disabled:hover:bg-transparent disabled:hover:text-gray-500"
      :aria-label="`Очистить выбор: ${accessibleName}`"
      :disabled="disabled"
      @click="clear"
    >
      <X :size="15" aria-hidden="true" />
    </button>
    <Teleport to="body" :disabled="!teleportMenu">
      <div
        v-if="isOpen"
        :id="menuId"
        ref="menu"
        :data-floating-select-menu="teleportMenu ? '' : undefined"
        :data-modal-floating-select-menu="
          teleportMenu && isWithinDialog ? '' : undefined
        "
        class="rounded-xl border border-gray-200 bg-white py-1 shadow-dropdown"
        :class="
          teleportMenu
            ? 'fixed z-[70] overflow-x-hidden overflow-y-auto'
            : 'absolute left-0 right-0 z-40 mt-1.5 overflow-hidden'
        "
        :style="teleportMenu ? menuStyle : undefined"
        role="group"
        :aria-label="`${accessibleName}: варианты`"
        @keydown="handleMenuKeydown"
      >
        <div v-if="searchable" class="border-b border-gray-100 p-2">
          <input
            ref="searchInput"
            v-model="search"
            type="search"
            class="min-h-[var(--admin-control-height-md)] w-full min-w-0 rounded-md border border-gray-200 px-3 py-1.5 text-sm outline-none admin-control-focus"
            :placeholder="searchPlaceholder"
            :maxlength="searchMaxLength"
            :aria-label="`Поиск: ${accessibleName}`"
          />
        </div>
        <div :class="teleportMenu ? undefined : 'max-h-64 overflow-y-auto'">
          <button
            v-for="option in filteredOptions"
            :key="option.value"
            data-select-option
            :data-value="option.value"
            type="button"
            :aria-pressed="option.value === modelValue"
            class="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm text-gray-500 transition hover:bg-gray-25"
            :class="{
              'bg-primary-50 font-semibold text-primary-500':
                option.value === modelValue,
            }"
            @click="select(option.value)"
          >
            <span class="min-w-0 break-words [overflow-wrap:anywhere]">{{
              option.label
            }}</span>
            <Check v-if="option.value === modelValue" :size="17" />
          </button>
          <p
            v-if="remoteSearch && searchStatus"
            role="status"
            class="px-3 py-3 text-sm text-gray-500"
          >
            {{ searchStatus }}
          </p>
          <p
            v-else-if="searchable && filteredOptions.length === 0"
            class="px-3 py-3 text-sm text-gray-500"
          >
            Ничего не найдено
          </p>
        </div>
        <div v-if="$slots.footer" ref="menuFooter" class="px-2">
          <slot name="footer" />
        </div>
      </div>
    </Teleport>
  </div>
</template>
