<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { ArrowLeft, Plus } from '@lucide/vue'
import ConfirmDialog from '../../../components/shared/ConfirmDialog.vue'
import UiAlert from '../../../components/ui/UiAlert.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiEmptyState from '../../../components/ui/UiEmptyState.vue'
import UiField from '../../../components/ui/UiField.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiLoadingState from '../../../components/ui/UiLoadingState.vue'
import UiNotification from '../../../components/ui/UiNotification.vue'
import UiPagination from '../../../components/ui/UiPagination.vue'
import { useSeoRedirects } from '../composables/useSeoRedirects'
import type { SeoRedirect } from '../types/seoRedirects.types'
import SeoSection from './SeoSection.vue'
import SeoSplitView from './SeoSplitView.vue'

const {
  items,
  pagination,
  error,
  loading,
  load,
  reload,
  editor,
  savedRule,
  deleting,
  mutationError,
  deleteError,
  fieldErrors,
  success,
  busy,
  dirty,
  openEditor,
  cancelEditor,
  confirmDiscard,
  updatePath,
  openDelete,
  save,
  remove,
} = useSeoRedirects()
const showMobileEditor = ref(false)
const editorTitleId = 'seo-redirect-editor-title'

function focusControl(id: string) {
  const element =
    document.getElementById(id) ?? document.getElementById('seo-redirect-add')
  element?.focus()
}

async function selectRule(rule?: SeoRedirect) {
  if (!openEditor(rule)) return
  showMobileEditor.value = true
  await nextTick()
  focusControl(rule ? editorTitleId : 'seo-redirect-source')
}

async function backToList(id = savedRule.value?.id) {
  showMobileEditor.value = false
  await nextTick()
  focusControl(
    id === undefined ? 'seo-redirect-add' : `seo-redirect-edit-${id}`,
  )
}

async function cancel() {
  const id = savedRule.value?.id
  cancelEditor()
  await backToList(id)
}

async function submitEditor() {
  const saved = await save()
  await nextTick()
  focusControl(
    saved
      ? editorTitleId
      : fieldErrors.value.target_path && !fieldErrors.value.source_path
        ? 'seo-redirect-target'
        : 'seo-redirect-source',
  )
}

async function confirmDelete() {
  if (!(await remove())) return
  showMobileEditor.value = false
  await nextTick()
  focusControl('seo-redirect-add')
}

function beforeUnload(event: BeforeUnloadEvent) {
  if (!dirty.value && !busy.value) return
  event.preventDefault()
  event.returnValue = ''
}

onMounted(() => {
  window.addEventListener('beforeunload', beforeUnload)
  void load()
})
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))
onBeforeRouteLeave(confirmDiscard)
</script>

<template>
  <SeoSection active="redirects">
    <UiNotification v-if="success" tone="success" @dismiss="success = ''">
      {{ success }}
    </UiNotification>
    <SeoSplitView
      :show-editor="showMobileEditor"
      :editor-title-id="editorTitleId"
    >
      <template #list>
        <UiButton
          id="seo-redirect-add"
          type="button"
          class="mb-4"
          :disabled="busy"
          @click="selectRule()"
        >
          <Plus :size="18" aria-hidden="true" />Добавить редирект
        </UiButton>
        <UiLoadingState v-if="loading" label="Загрузка редиректов…" />
        <template v-else-if="error">
          <UiAlert>{{ error }}</UiAlert>
          <UiButton
            type="button"
            variant="surface"
            class="mt-3"
            @click="reload"
          >
            Повторить загрузку
          </UiButton>
        </template>
        <UiEmptyState
          v-else-if="!items.length"
          label="Ручных редиректов пока нет."
        />
        <ul
          v-else
          class="divide-y divide-gray-100"
          aria-label="Ручные редиректы"
        >
          <li v-for="rule in items" :key="rule.id" class="min-w-0 py-1">
            <UiButton
              :id="`seo-redirect-edit-${rule.id}`"
              type="button"
              variant="surface"
              class="w-full min-w-0 border border-transparent px-2 text-left"
              :class="{ 'seo-record-current': savedRule?.id === rule.id }"
              :aria-current="savedRule?.id === rule.id ? 'true' : undefined"
              :aria-label="`Редактировать ${rule.source_path}`"
              :aria-describedby="`seo-redirect-target-${rule.id}`"
              :disabled="busy"
              @click="selectRule(rule)"
            >
              <span class="min-w-0 flex-1 py-1 [overflow-wrap:anywhere]">
                <span class="block">{{ rule.source_path }}</span>
                <span
                  :id="`seo-redirect-target-${rule.id}`"
                  class="block text-xs font-normal"
                >
                  {{ rule.target_path }}
                </span>
              </span>
            </UiButton>
          </li>
        </ul>
        <UiPagination
          v-if="pagination && !loading && !error"
          :meta="pagination"
          :loading="busy"
          @change="load"
        />
      </template>

      <UiButton
        v-if="editor"
        type="button"
        variant="neutral-ghost"
        class="mb-3 lg:hidden"
        :disabled="busy"
        @click="backToList()"
        ><ArrowLeft :size="18" aria-hidden="true" />К списку</UiButton
      >
      <header class="mb-4">
        <h2
          :id="editorTitleId"
          tabindex="-1"
          class="admin-focus rounded-sm text-xl font-bold text-gray-500 [overflow-wrap:anywhere] sm:text-2xl"
        >
          {{
            editor
              ? editor.id === null
                ? 'Добавить редирект'
                : 'Редактировать редирект'
              : 'Редактор редиректов'
          }}
        </h2>
        <p
          v-if="savedRule"
          class="mt-1 text-sm text-gray-500 [overflow-wrap:anywhere]"
        >
          {{ savedRule.source_path }}
        </p>
      </header>
      <span class="sr-only" role="status">{{
        busy && !deleting ? 'Сохранение…' : ''
      }}</span>
      <form
        v-if="editor"
        class="space-y-5"
        :aria-labelledby="editorTitleId"
        aria-describedby="seo-redirect-path-help"
        :aria-busy="busy"
        @submit.prevent="submitEditor"
      >
        <fieldset
          :disabled="busy"
          class="grid min-w-0 gap-4 border-t border-gray-200 pt-4"
        >
          <legend class="sr-only">Адреса страниц</legend>
          <p id="seo-redirect-path-help" class="text-sm text-gray-500">
            Введите пути с начальным «/», без домена, параметров и якоря.
          </p>
          <UiField
            label="Старый адрес"
            :error="fieldErrors.source_path"
            required
          >
            <UiInput
              id="seo-redirect-source"
              :model-value="editor.paths.source_path"
              :aria-invalid="fieldErrors.source_path ? 'true' : undefined"
              :disabled="busy"
              required
              maxlength="1024"
              placeholder="/staryy-adres"
              autocomplete="off"
              autocapitalize="none"
              spellcheck="false"
              @update:model-value="updatePath('source_path', $event)"
            />
          </UiField>
          <UiField
            label="Новый адрес"
            :error="fieldErrors.target_path"
            required
          >
            <UiInput
              id="seo-redirect-target"
              :model-value="editor.paths.target_path"
              :aria-invalid="fieldErrors.target_path ? 'true' : undefined"
              :disabled="busy"
              required
              maxlength="1024"
              placeholder="/category/plitka"
              autocomplete="off"
              autocapitalize="none"
              spellcheck="false"
              @update:model-value="updatePath('target_path', $event)"
            />
          </UiField>
        </fieldset>
        <footer class="space-y-3 border-t border-gray-200 pt-4">
          <UiAlert v-if="mutationError">{{ mutationError }}</UiAlert>
          <div class="flex flex-wrap justify-end gap-3">
            <UiButton
              v-if="savedRule"
              type="button"
              variant="danger-ghost"
              class="mr-auto"
              :disabled="busy"
              @click="openDelete"
            >
              Удалить
            </UiButton>
            <UiButton
              v-if="dirty || editor.id === null"
              type="button"
              variant="surface"
              :disabled="busy"
              @click="cancel"
            >
              Отмена
            </UiButton>
            <UiButton
              type="submit"
              :loading="busy && !deleting"
              :disabled="busy || !dirty"
            >
              {{ busy && !deleting ? 'Сохранение…' : 'Сохранить' }}
            </UiButton>
          </div>
        </footer>
      </form>
      <UiEmptyState
        v-else-if="!loading && !error"
        label="Добавьте редирект, чтобы указать старый и новый адреса."
      />
    </SeoSplitView>
    <ConfirmDialog
      :open="deleting !== null"
      title="Удалить редирект?"
      description="Ручное перенаправление будет удалено."
      :error="deleteError"
      :busy="busy"
      @close="deleting = null"
      @confirm="confirmDelete"
    />
  </SeoSection>
</template>
