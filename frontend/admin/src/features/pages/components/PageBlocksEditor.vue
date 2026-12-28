<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import {
  onBeforeRouteLeave,
  onBeforeRouteUpdate,
  useRoute,
  useRouter,
} from 'vue-router'
import UiNotification from '../../../components/ui/UiNotification.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiCard from '../../../components/ui/UiCard.vue'
import UiTabs from '../../../components/ui/UiTabs.vue'
import { Settings } from '@lucide/vue'
import UiCheckbox from '../../../components/ui/UiCheckbox.vue'
import ConfirmDialog from '../../../components/shared/ConfirmDialog.vue'
import type { ContentPage } from '../types/page.types'
import type { PageEditorBindings } from '../types/editor.types'
import type { BlockType } from '../types/block.types'
import { blockLabels } from '../validation/blocks'
import { usePageBlocks } from '../composables/usePageBlocks'
import BlockSettings from './BlockSettings.vue'
import PageBlockList from './PageBlockList.vue'
import PageSettingsPanel from './PageSettingsPanel.vue'
import PageSeoPanel from './PageSeoPanel.vue'

const props = withDefaults(
  defineProps<{ page: ContentPage; showActions?: boolean }>(),
  { showActions: true },
)
const emit = defineEmits<{
  saved: [page: ContentPage]
  pending: [value: boolean]
  busy: [value: boolean]
}>()
const editor = usePageBlocks(
  () => props.page,
  (page) => emit('saved', page),
)
const route = useRoute()
const router = useRouter()
const tab = ref('blocks')
const removing = ref<string | null>(null)
const tabsId = useId()
const tabs = [
  { value: 'blocks', label: 'Блоки' },
  { value: 'settings', label: 'Настройки' },
  { value: 'seo', label: 'SEO' },
]
const blockResourceDirty = ref(false)
const blockResourceBusy = ref(false)
const seoResourceDirty = ref(false)
const seoResourceBusy = ref(false)
const introResourceDirty = ref(false)
const introResourceBusy = ref(false)
watch(
  () =>
    blockResourceDirty.value ||
    seoResourceDirty.value ||
    introResourceDirty.value,
  (value) => (editor.resourceDirty.value = value),
)
watch(
  () =>
    blockResourceBusy.value || seoResourceBusy.value || introResourceBusy.value,
  (value) => (editor.resourceBusy.value = value),
)
const blocks = computed(() => editor.form.value.blocks ?? [])
const selected = computed(
  () =>
    blocks.value.find((block) => block.id === route.query.block) ??
    blocks.value[0],
)
watch(editor.pending, (value) => emit('pending', value), { immediate: true })
watch(
  () => editor.busy.value || editor.resourceBusy.value,
  (value) => emit('busy', value),
  { immediate: true },
)
function select(id: string): void {
  if (editor.resourceDirty.value) return
  void router.replace({ query: { ...route.query, block: id } })
}
function add(type: BlockType): void {
  const id = editor.add(type)
  if (id) select(id)
}
function remove(): void {
  editor.form.value.blocks = blocks.value.filter(
    (block) => block.id !== removing.value,
  )
  removing.value = null
}
function beforeUnload(event: BeforeUnloadEvent): void {
  if (!editor.pending.value) return
  event.preventDefault()
  event.returnValue = ''
}
function confirmLeave(): boolean {
  if (editor.busy.value || editor.resourceBusy.value) return false
  return (
    !editor.pending.value ||
    window.confirm(
      'Есть несохранённые изменения. Покинуть редактор и потерять их?',
    )
  )
}
onBeforeRouteUpdate((to, from) => {
  if (
    to.query.page === from.query.page &&
    to.query.section === from.query.section
  )
    return !editor.resourceDirty.value && !editor.resourceBusy.value
  return confirmLeave()
})
onBeforeRouteLeave(confirmLeave)
onMounted(() => window.addEventListener('beforeunload', beforeUnload))
defineExpose({
  save: editor.save,
  publish: editor.publish,
  dirty: editor.dirty,
  pending: editor.pending,
  busy: computed(() => editor.busy.value || editor.resourceBusy.value),
  resourceDirty: editor.resourceDirty,
} satisfies PageEditorBindings)
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', beforeUnload)
  emit('pending', false)
  emit('busy', false)
})
</script>

<template>
  <section class="min-w-0" aria-label="Редактор содержимого страницы">
    <p v-if="page.slug === 'catalog'" class="mb-4 text-sm text-gray-500">
      Страница /catalog показывает самостоятельный каталог товаров с фильтрами.
      Здесь можно настроить название, вступительное изображение и SEO. Блоки
      этой страницы сохраняются, но не выводятся в каталоге и его предпросмотре.
      Блок «Каталог» на других страницах показывает подборки, созданные
      редактором. Категории, их порядок, товары и фильтруемые характеристики
      управляются в товарном каталоге.
    </p>
    <UiTabs
      :id="tabsId"
      v-model="tab"
      label="Редактор страницы"
      :items="
        tabs.map((item) => ({
          ...item,
          disabled: editor.busy.value || editor.resourceBusy.value,
        }))
      "
    />
    <UiNotification v-if="editor.error.value">{{
      editor.error.value
    }}</UiNotification>
    <UiNotification v-if="editor.success.value" tone="success">{{
      editor.success.value
    }}</UiNotification>
    <div
      v-show="tab === 'blocks'"
      :id="`${tabsId}-blocks-panel`"
      role="tabpanel"
      :aria-labelledby="`${tabsId}-blocks`"
      tabindex="0"
      class="min-w-0 space-y-3 pt-5 admin-focus"
    >
      <PageBlockList
        :blocks="blocks"
        :selected-id="selected?.id"
        :dirty="editor.dirty.value"
        :busy="editor.busy.value"
        :resource-dirty="editor.resourceDirty.value"
        @select="select"
        @add="add"
        @move="editor.move"
        @remove="removing = $event"
      />
      <UiCard
        v-if="selected"
        class="min-w-0"
        :aria-label="`Настройки: ${blockLabels[selected.type]}`"
      >
        <template #header>
          <h3 class="flex items-center gap-3 font-semibold text-gray-500">
            <Settings
              :size="20"
              class="shrink-0"
              aria-hidden="true"
            />Настройки: {{ blockLabels[selected.type] }}
          </h3>
        </template>
        <UiCheckbox
          mode="boolean"
          class="mb-3"
          :checked="selected.enabled"
          :disabled="editor.busy.value || editor.resourceDirty.value"
          @update:checked="selected.enabled = $event"
          >Показывать блок на сайте</UiCheckbox
        >
        <BlockSettings
          :key="selected.id"
          :block="selected"
          :disabled="editor.busy.value"
          @dirty="blockResourceDirty = $event"
          @busy="blockResourceBusy = $event"
        />
      </UiCard>
    </div>
    <div
      v-show="tab === 'settings'"
      :id="`${tabsId}-settings-panel`"
      role="tabpanel"
      :aria-labelledby="`${tabsId}-settings`"
      tabindex="0"
      class="min-w-0 space-y-3 py-3 admin-focus"
    >
      <PageSettingsPanel
        v-model="editor.form.value"
        :page="page"
        :busy="editor.busy.value"
        :resource-busy="editor.resourceBusy.value"
        @pending="introResourceDirty = $event"
        @uploading="introResourceBusy = $event"
      >
        <template v-if="$slots['settings-actions']" #settings-actions>
          <slot name="settings-actions" />
        </template>
      </PageSettingsPanel>
    </div>
    <div
      v-show="tab === 'seo'"
      :id="`${tabsId}-seo-panel`"
      role="tabpanel"
      :aria-labelledby="`${tabsId}-seo`"
      tabindex="0"
      class="min-w-0 py-3 admin-focus"
    >
      <PageSeoPanel
        v-model="editor.form.value"
        :page-id="page.id"
        :busy="editor.busy.value"
        :resource-busy="editor.resourceBusy.value"
        @pending="seoResourceDirty = $event"
        @uploading="seoResourceBusy = $event"
      />
    </div>
    <p
      v-if="editor.dirty.value"
      class="mt-5 text-sm text-gray-500"
      role="status"
    >
      Есть несохранённые изменения страницы. Сохраните черновик перед
      публикацией.
    </p>
    <div
      v-if="showActions"
      class="mt-6 flex flex-wrap gap-2 border-t border-gray-200 pt-4"
    >
      <UiButton
        :loading="editor.busy.value"
        :disabled="editor.resourceDirty.value || !editor.dirty.value"
        @click="editor.save"
        >Сохранить черновик блоков</UiButton
      >
      <UiButton
        variant="secondary"
        :disabled="
          editor.pending.value ||
          (page.is_published && !page.has_unpublished_changes)
        "
        @click="editor.publish"
        >Опубликовать блоки страницы</UiButton
      >
    </div>
    <ConfirmDialog
      :open="removing !== null"
      title="Удалить блок?"
      description="Блок будет удалён из локального черновика. Файлы и связанные баннеры сохранятся."
      @close="removing = null"
      @confirm="remove"
    />
  </section>
</template>
