<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute } from 'vue-router'
import { ArrowLeft } from '@lucide/vue'
import UiAlert from '../../../components/ui/UiAlert.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiEmptyState from '../../../components/ui/UiEmptyState.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiLoadingState from '../../../components/ui/UiLoadingState.vue'
import UiPagination from '../../../components/ui/UiPagination.vue'
import MediaImagePreview from '../../media/components/MediaImagePreview.vue'
import { seoEntityType, useSeoWorkspace } from '../composables/useSeoWorkspace'
import type { SeoEntity } from '../types/seo.types'
import { seoImageUrl } from '../utils/seoImageUrl'
import SeoEditor from './SeoEditor.vue'
import SeoSection from './SeoSection.vue'
import SeoSplitView from './SeoSplitView.vue'

const route = useRoute()
const {
  type,
  search,
  items,
  pagination,
  listLoading,
  listError,
  loadList,
  reloadList,
  changeType,
  selected,
  detail,
  form,
  detailLoading,
  detailError,
  saving,
  saveError,
  success,
  aiDraftsAvailable,
  loadAiDraftsAvailability,
  applyAiDraft,
  hasFields,
  dirty,
  openEditor,
  confirmDiscard,
  loadDetail,
  clearFields,
  save,
} = useSeoWorkspace(seoEntityType(route.query.type))
const showMobileEditor = ref(false)

function selectEntity(item: SeoEntity): void {
  if (!openEditor(item)) return
  showMobileEditor.value = true
  void nextTick(() => document.getElementById('seo-editor-title')?.focus())
}

function backToList(): void {
  showMobileEditor.value = false
  void nextTick(() =>
    (
      document.getElementById(`seo-entity-${selected.value?.id}`) ??
      document.getElementById('seo-entity-search')
    )?.focus(),
  )
}

function beforeUnload(event: BeforeUnloadEvent): void {
  if (!dirty.value && !saving.value) return
  event.preventDefault()
  event.returnValue = ''
}

onMounted(() => {
  window.addEventListener('beforeunload', beforeUnload)
  void loadList()
  void loadAiDraftsAvailability()
})
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))
onBeforeRouteLeave(confirmDiscard)
onBeforeRouteUpdate((to) => {
  const next = seoEntityType(to.query.type)
  if (next === type.value) return true
  if (!changeType(next)) return false
  showMobileEditor.value = false
  return true
})

watch(saving, async (busy) => {
  if (busy) return
  await nextTick()
  if (document.activeElement === document.body)
    document.getElementById('seo-editor-title')?.focus({ preventScroll: true })
})
</script>

<template>
  <SeoSection :active="type">
    <SeoSplitView
      :show-editor="showMobileEditor"
      editor-title-id="seo-editor-title"
    >
      <template #list>
        <form
          role="search"
          aria-label="Поиск в каталоге"
          class="mb-4"
          @submit.prevent="loadList()"
        >
          <UiInput
            id="seo-entity-search"
            v-model="search"
            searchable
            maxlength="255"
            aria-label="Поиск в каталоге"
            :placeholder="
              type === 'product'
                ? 'Название, slug или SKU'
                : 'Название или slug'
            "
          />
        </form>
        <UiLoadingState v-if="listLoading" label="Загрузка списка…" />
        <template v-else-if="listError">
          <UiAlert>{{ listError }}</UiAlert>
          <UiButton
            type="button"
            variant="surface"
            class="mt-3"
            @click="reloadList"
            >Повторить загрузку</UiButton
          >
        </template>
        <UiEmptyState
          v-else-if="!items.length"
          :label="
            search.trim()
              ? 'Ничего не найдено.'
              : 'В этом разделе пока нет записей.'
          "
        />
        <ul v-else class="divide-y divide-gray-100">
          <li v-for="item in items" :key="item.id" class="min-w-0 py-1">
            <UiButton
              :id="`seo-entity-${item.id}`"
              variant="surface"
              type="button"
              class="w-full min-w-0 border border-transparent px-2 text-left"
              :class="{ 'seo-record-current': selected?.id === item.id }"
              :aria-current="selected?.id === item.id ? 'true' : undefined"
              :aria-label="`Редактировать SEO — ${item.name}`"
              :aria-describedby="`seo-entity-slug-${item.id}`"
              @click="selectEntity(item)"
            >
              <MediaImagePreview
                :url="seoImageUrl(item.image_url)"
                alt=""
                lazy
                class="h-12 w-12"
              />
              <span class="min-w-0 flex-1 py-1 [overflow-wrap:anywhere]">
                <span class="block">{{ item.name }}</span>
                <span
                  :id="`seo-entity-slug-${item.id}`"
                  class="block text-xs font-normal"
                  >{{ item.slug }}</span
                >
              </span>
            </UiButton>
          </li>
        </ul>
        <UiPagination
          v-if="pagination && !listLoading && !listError"
          :meta="pagination"
          @change="loadList"
        />
      </template>
      <UiButton
        v-if="selected"
        type="button"
        variant="neutral-ghost"
        class="mb-3 lg:hidden"
        @click="backToList"
        ><ArrowLeft :size="18" aria-hidden="true" />К списку</UiButton
      >
      <header class="mb-4">
        <h2
          id="seo-editor-title"
          tabindex="-1"
          class="admin-focus rounded-sm text-xl font-bold text-gray-500 [overflow-wrap:anywhere] sm:text-2xl"
        >
          {{ detail?.name ?? selected?.name ?? 'Редактор SEO' }}
        </h2>
        <p
          v-if="selected"
          class="mt-1 text-sm text-gray-500 [overflow-wrap:anywhere]"
        >
          {{ detail?.slug ?? selected.slug }}
        </p>
      </header>
      <UiLoadingState v-if="detailLoading" label="Загрузка SEO-метаданных…" />
      <div v-else-if="detailError">
        <UiAlert>{{ detailError }}</UiAlert>
        <UiButton
          type="button"
          variant="surface"
          class="mt-3"
          @click="loadDetail"
          >Повторить загрузку</UiButton
        >
      </div>
      <SeoEditor
        v-else-if="detail"
        :key="`${type}-${detail.id}`"
        v-model="form"
        :detail="detail"
        :type="type"
        :ai-drafts-available="aiDraftsAvailable"
        :apply-ai-draft="applyAiDraft"
        :saving="saving"
        :error="saveError"
        :success="success"
        :has-fields="hasFields"
        :dirty="dirty"
        @clear="clearFields"
        @save="save"
      />
      <UiEmptyState v-else label="Выберите запись в списке." />
    </SeoSplitView>
  </SeoSection>
</template>
