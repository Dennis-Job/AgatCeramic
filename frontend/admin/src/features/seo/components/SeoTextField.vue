<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiField from '../../../components/ui/UiField.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiTextarea from '../../../components/ui/UiTextarea.vue'

const props = defineProps<{
  label: string
  help?: string
  automatic: string
  maxlength: number
  multiline?: boolean
  disabled: boolean
}>()
const model = defineModel<string | null>({ required: true })
const fieldId = useId()
const editing = ref(false)
const startedFromAutomatic = ref(false)
const seed = ref('')
const draft = ref('')
const inherited = computed(() => !model.value?.trim())
const value = computed(() =>
  editing.value ? draft.value : (model.value ?? props.automatic),
)
const canKeep = computed(
  () =>
    editing.value &&
    startedFromAutomatic.value &&
    model.value === null &&
    draft.value.trim() &&
    draft.value.trim().length <= props.maxlength,
)

function focusAction(id: string): void {
  void nextTick(() => document.getElementById(id)?.focus())
}

function startEditing(focus = true): void {
  draft.value = model.value ?? props.automatic
  seed.value = draft.value.trim()
  startedFromAutomatic.value = model.value === null
  editing.value = true
  if (focus) focusAction(fieldId)
}

defineExpose({ startEditing })

function update(text: string): void {
  draft.value = text
  model.value =
    startedFromAutomatic.value && text.trim() === seed.value ? null : text
}

function keep(): void {
  model.value = draft.value
  startedFromAutomatic.value = false
  focusAction(fieldId)
}

function reset(): void {
  model.value = null
  startedFromAutomatic.value = false
  editing.value = false
  focusAction(`${fieldId}-customize`)
}
</script>

<template>
  <div class="min-w-0">
    <UiField :label="label" :help="help">
      <UiTextarea
        v-if="multiline"
        :id="fieldId"
        :model-value="value"
        :maxlength="maxlength"
        :readonly="!editing"
        :disabled="disabled"
        :aria-describedby="inherited ? `${fieldId}-automatic` : undefined"
        compact
        rows="3"
        @update:model-value="update"
      />
      <UiInput
        v-else
        :id="fieldId"
        :model-value="value"
        :maxlength="maxlength"
        :readonly="!editing"
        :disabled="disabled"
        :aria-describedby="inherited ? `${fieldId}-automatic` : undefined"
        @update:model-value="update"
      />
    </UiField>
    <div class="mt-1 flex min-h-8 flex-wrap items-center gap-1">
      <span
        v-if="inherited"
        :id="`${fieldId}-automatic`"
        class="mr-auto text-xs text-gray-500"
        >Автоматически</span
      >
      <UiButton
        v-if="!editing"
        :id="`${fieldId}-customize`"
        type="button"
        variant="primary-ghost"
        size="sm"
        class="ml-auto"
        :aria-label="`${inherited ? 'Настроить' : 'Изменить'} — ${label}`"
        :disabled="disabled"
        @click="startEditing()"
        >{{ inherited ? 'Настроить' : 'Изменить' }}</UiButton
      >
      <UiButton
        v-if="canKeep"
        type="button"
        variant="primary-ghost"
        size="sm"
        :aria-label="`Оставить своё значение — ${label}`"
        :disabled="disabled"
        @click="keep"
        >Оставить своё значение</UiButton
      >
      <UiButton
        v-if="editing || !inherited"
        type="button"
        variant="neutral-ghost"
        size="sm"
        :class="{ 'ml-auto': editing }"
        :aria-label="`Сбросить — ${label}`"
        :disabled="disabled"
        @click="reset"
        >Сбросить</UiButton
      >
    </div>
  </div>
</template>
