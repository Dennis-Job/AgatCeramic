<script setup lang="ts">
import { computed, ref } from 'vue'
import { Trash2 } from '@lucide/vue'
import ConfirmDialog from '../../../components/shared/ConfirmDialog.vue'
import AdminEditorLayout from '../../../components/shared/AdminEditorLayout.vue'
import AdminStickyActions from '../../../components/shared/AdminStickyActions.vue'
import UiNotification from '../../../components/ui/UiNotification.vue'
import UiBadge from '../../../components/ui/UiBadge.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiEmptyState from '../../../components/ui/UiEmptyState.vue'
import UiLoadingState from '../../../components/ui/UiLoadingState.vue'
import { usePagesWorkspace } from '../composables/usePagesWorkspace'
import PagesNavigation from './PagesNavigation.vue'
import type { ContentPage } from '../types/page.types'
import HomePageWorkspace from './HomePageWorkspace.vue'
import type {
  HomePageWorkspaceHandle,
  PageEditorHandle,
} from '../types/editor.types'
import PageFormDialog from './PageFormDialog.vue'
import { systemPageSlugs } from '../validation/page'
import PageBlocksEditor from './PageBlocksEditor.vue'
import DraftPreview from '../../content-preview/components/DraftPreview.vue'

const {
  pages,
  deleting,
  fetchedPage,
  selectedLoading,
  selectedError,
  selectedId,
  selectedPage,
  isHomeSelected,
  previewRevision,
  blocksSaved,
  removeSelected,
  submitPage,
  publishSelected,
  confirmDelete,
} = usePagesWorkspace()
const blocksPending = ref(false)
const blockEditor = ref<PageEditorHandle | null>(null)
const homeEditor = ref<HomePageWorkspaceHandle | null>(null)
const homePage = ref<ContentPage | null>(null)
const activeEditor = computed(() =>
  isHomeSelected.value ? homeEditor.value?.editor : blockEditor.value,
)
const currentPage = computed(() =>
  isHomeSelected.value ? homePage.value : selectedPage.value,
)
function homeSaved(page: ContentPage): void {
  homePage.value = page
  previewRevision.value++
}
</script>

<template>
  <section class="min-w-0">
    <UiNotification v-if="pages.success.value" tone="success">{{
      pages.success.value
    }}</UiNotification>
    <AdminEditorLayout>
      <template #toolbar-navigation
        ><slot name="toolbar-navigation"
      /></template>
      <template #toolbar>
        <div class="flex min-w-0 flex-wrap items-center gap-3">
          <h1 class="min-w-0 break-words text-xl font-semibold">
            {{
              isHomeSelected
                ? 'Главная страница'
                : (selectedPage?.title ?? 'Страницы')
            }}
          </h1>
          <UiBadge
            v-if="currentPage"
            :tone="currentPage.is_published ? 'success' : 'neutral'"
            >{{
              currentPage.is_published ? 'Опубликована' : 'Черновик'
            }}</UiBadge
          >
          <span
            v-if="currentPage?.has_unpublished_changes"
            class="text-xs text-gray-500"
            >В черновике есть неопубликованные изменения.</span
          >
        </div>
        <AdminStickyActions v-if="activeEditor && currentPage">
          <UiButton
            variant="secondary"
            aria-label="Сохранить черновик блоков"
            :loading="activeEditor.busy"
            :disabled="
              activeEditor.resourceDirty ||
              !activeEditor.dirty ||
              pages.busy.value
            "
            @click="activeEditor.save"
            >Сохранить черновик</UiButton
          >
          <UiButton
            aria-label="Опубликовать блоки страницы"
            :disabled="
              activeEditor.busy ||
              blocksPending ||
              pages.busy.value ||
              (currentPage.is_published && !currentPage.has_unpublished_changes)
            "
            @click="activeEditor.publish"
            >Опубликовать</UiButton
          >
        </AdminStickyActions>
      </template>
      <template #navigation>
        <PagesNavigation
          :items="pages.items.value"
          :pagination="pages.pagination.value"
          :loading="pages.loading.value"
          :error="pages.error.value"
          :busy="pages.busy.value"
          :pending="blocksPending"
          :fetched-page="fetchedPage"
          :selected-id="selectedId"
          :is-home-selected="isHomeSelected"
          @create="pages.openEditor()"
          @load="pages.load"
        />
      </template>
      <template #editor>
        <div class="min-w-0">
          <HomePageWorkspace
            v-if="isHomeSelected"
            ref="homeEditor"
            embedded
            @saved="homeSaved"
            @pending="blocksPending = $event"
          />
          <UiLoadingState
            v-else-if="pages.loading.value || selectedLoading"
            label="Загрузка страницы…"
          />
          <template v-else-if="selectedPage">
            <UiNotification v-if="pages.publishError.value">{{
              pages.publishError.value
            }}</UiNotification>
            <PageBlocksEditor
              ref="blockEditor"
              :key="selectedPage.id"
              :page="selectedPage"
              :show-actions="false"
              @saved="blocksSaved"
              @pending="blocksPending = $event"
            >
              <template #settings-actions>
                <p
                  v-if="selectedPage.published_at"
                  class="w-full text-xs text-gray-500"
                >
                  Последняя публикация:
                  {{
                    new Date(selectedPage.published_at).toLocaleString('ru-RU')
                  }}
                </p>
                <UiButton
                  v-if="selectedPage.is_published"
                  variant="secondary"
                  size="sm"
                  :disabled="pages.busy.value || blocksPending"
                  @click="publishSelected(true)"
                  >Снять с публикации</UiButton
                >
                <UiButton
                  v-if="!systemPageSlugs.includes(selectedPage.slug)"
                  variant="danger-ghost"
                  size="sm"
                  :aria-label="`Удалить страницу ${selectedPage.title}`"
                  :disabled="pages.busy.value || blocksPending"
                  @click="confirmDelete(selectedPage)"
                  ><Trash2 :size="17" aria-hidden="true" />Удалить
                  страницу</UiButton
                >
              </template>
            </PageBlocksEditor>
          </template>
          <div v-else-if="selectedError">
            <UiNotification>{{ selectedError }}</UiNotification>
            <UiButton
              class="mt-2"
              size="sm"
              variant="secondary"
              @click="pages.load()"
              >Повторить загрузку</UiButton
            >
          </div>
          <UiEmptyState
            v-else-if="selectedId !== null"
            label="Выбранная страница не найдена в текущем списке. Переключите страницу списка или выберите главную."
          />
          <UiEmptyState
            v-else
            label="Выберите страницу слева, чтобы увидеть её настройки."
          />
        </div>
      </template>
      <template #preview>
        <DraftPreview
          :slug="isHomeSelected ? 'home' : selectedPage?.slug"
          :revision="previewRevision"
          :pending="blocksPending || pages.editorOpen.value"
        />
      </template>
    </AdminEditorLayout>
    <PageFormDialog
      :open="pages.editorOpen.value"
      :editing="Boolean(pages.editing.value)"
      :busy="pages.busy.value"
      :error="pages.formError.value"
      :form="pages.form.value"
      @close="pages.closeEditor"
      @submit="submitPage"
    />
    <ConfirmDialog
      :open="Boolean(deleting)"
      title="Удалить страницу?"
      :description="`Страница «${deleting?.title ?? ''}» будет удалена, а публичная ссылка перестанет работать.`"
      :busy="pages.busy.value"
      :error="pages.deleteError.value"
      @close="deleting = null"
      @confirm="removeSelected"
    />
  </section>
</template>
