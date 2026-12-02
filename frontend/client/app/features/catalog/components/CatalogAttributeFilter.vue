<script setup lang="ts">
import UiButton from '~/components/ui/UiButton.vue'
import UiCheckbox from '~/components/ui/UiCheckbox.vue'
import UiColorSwatch from '~/components/ui/UiColorSwatch.vue'
import { hexColor } from '~/utils/hexColor'
import type { AttributeFilter, CatalogAttribute } from '../types/catalog'

const props = defineProps<{
  attribute: CatalogAttribute
  visibleOptionsLimit?: number | null
}>()
const model = defineModel<AttributeFilter>()
const emit = defineEmits<{ change: [delayed: boolean] }>()
const value = computed(() => model.value || {})
const expanded = ref(false)
const optionsId = useId()
const group = useTemplateRef<HTMLFieldSetElement>('group')
const optionsList = useTemplateRef<HTMLDivElement>('optionsList')
const colors = computed(
  () =>
    ['tsvet', 'color'].includes(props.attribute.slug) &&
    ['select', 'multiselect'].includes(props.attribute.type),
)
const title = computed(
  () =>
    props.attribute.name +
    (props.attribute.unit ? ' · ' + props.attribute.unit : ''),
)
const options = computed(() => {
  const options = props.attribute.options
  return [
    ...options,
    ...(value.value.values || [])
      .filter((value) => !options.some((option) => option.value === value))
      .map((value) => ({
        value,
        label:
          props.attribute.type === 'boolean'
            ? value === 'true'
              ? 'Да'
              : value === 'false'
                ? 'Нет'
                : value
            : value,
      })),
  ]
})
function isInitiallyVisible(option: { value: string }, index: number) {
  return (
    props.visibleOptionsLimit == null ||
    index < props.visibleOptionsLimit ||
    !!value.value.values?.includes(option.value)
  )
}
const firstHiddenIndex = computed(() =>
  options.value.findIndex(
    (option, index) => !isInitiallyVisible(option, index),
  ),
)
const visibleOptions = computed(() =>
  expanded.value ? options.value : options.value.filter(isInitiallyVisible),
)
const disclosureLabel = computed(() =>
  expanded.value ? 'Свернуть' : 'Показать ещё',
)
async function toggleOptions() {
  expanded.value = !expanded.value
  if (!expanded.value) return
  const index = firstHiddenIndex.value
  await nextTick()
  optionsList.value?.querySelectorAll('input')[index]?.focus()
}
async function toggle(option: string, checked: boolean) {
  const focused = checked ? null : document.activeElement
  const restoreFocus = focused && optionsList.value?.contains(focused)
  const values = (value.value.values || []).filter((value) => value !== option)
  if (checked) values.push(option)
  model.value = { values }
  emit('change', false)
  if (!restoreFocus) return

  // An option beyond the limit can disappear when unchecked.
  await nextTick()
  if (focused.isConnected) return
  const fallback =
    group.value?.querySelector<HTMLButtonElement>('button[aria-expanded]') ??
    optionsList.value?.querySelector('input') ??
    group.value
  fallback?.focus()
}
</script>

<template>
  <fieldset ref="group" class="attribute-filter" tabindex="-1">
    <legend>{{ title }}</legend>
    <div
      :id="optionsId"
      ref="optionsList"
      :class="{ 'attribute-filter__colors': colors }"
    >
      <template v-for="option in visibleOptions" :key="option.value">
        <UiColorSwatch
          v-if="colors && hexColor(option.value)"
          :color="option.value"
          :label="option.label"
          :title="option.label"
          :model-value="value.values?.includes(option.value) || false"
          @update:model-value="toggle(option.value, $event)"
        />
        <UiCheckbox
          v-else
          :variant="attribute.type === 'boolean' ? 'switch' : undefined"
          :label="option.label"
          :title="option.label"
          size="compact"
          :model-value="value.values?.includes(option.value) || false"
          @update:model-value="toggle(option.value, $event)"
        />
      </template>
    </div>
    <UiButton
      v-if="firstHiddenIndex >= 0"
      class="attribute-filter__disclosure"
      variant="outline"
      size="small"
      :aria-expanded="expanded"
      :aria-controls="optionsId"
      :aria-label="`${disclosureLabel} — ${title}`"
      @click="toggleOptions"
    >
      {{ disclosureLabel }}
    </UiButton>
    <p v-if="!options.length" class="attribute-filter__empty">
      Нет доступных значений
    </p>
  </fieldset>
</template>

<style scoped>
.attribute-filter {
  min-width: 0;
  margin: 0;
  border: 0;
  border-top: 1px solid var(--color-line);
  padding: 16px 0 0;
}
legend {
  float: left;
  width: 100%;
  margin-bottom: 8px;
  padding: 0;
  font-size: 13px;
  font-weight: 500;
  overflow-wrap: anywhere;
}
legend + * {
  clear: both;
}
.attribute-filter__colors {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.attribute-filter__disclosure {
  margin-top: 8px;
}
.attribute-filter__empty {
  color: var(--color-muted);
  font-size: 13px;
}
</style>
