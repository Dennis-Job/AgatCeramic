<script setup lang="ts">
import {
  nextTick,
  onActivated,
  onDeactivated,
  onScopeDispose,
  ref,
  watch,
} from 'vue'
import { Download, FileSpreadsheet, Upload } from '@lucide/vue'
import UiNotification from '../../../components/ui/UiNotification.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiCard from '../../../components/ui/UiCard.vue'
import UiAlert from '../../../components/ui/UiAlert.vue'
import UiFileDropzone from '../../../components/ui/UiFileDropzone.vue'
import UiProgressBar from '../../../components/ui/UiProgressBar.vue'
import AdminWorkspace from '../../../components/shared/AdminWorkspace.vue'
import PageHeader from '../../../components/shared/PageHeader.vue'
import ProductImportStatus from './ProductImportStatus.vue'
import type { useProductExcelImport } from '../composables/useProductExcelImport'

const props = defineProps<{
  workflow: ReturnType<typeof useProductExcelImport>
  idPrefix: string
  title: string
  description: string
  preparationTitle: string
  templateLabel: string
  uploadTitle: string
  fileLabel: string
  fileDescription: string
  progressLabel: string
  summaryLabel: string
  dropzoneAttribute: string
}>()
const {
  file,
  result,
  downloading,
  uploading,
  error,
  notice,
  pollingError,
  busy,
  finished,
  progress,
  downloadTemplate,
  poll,
  upload,
} = props.workflow
const active = ref(true)
onActivated(() => {
  active.value = true
})
onDeactivated(() => {
  active.value = false
})
onScopeDispose(() => {
  active.value = false
})
const input = ref<HTMLInputElement | null>(null)

function selectFile(event: Event) {
  const target = event.target as HTMLInputElement
  if (!busy.value) props.workflow.selectFile(target.files?.[0] ?? null)
  target.value = ''
}
function selectDroppedFile(files: FileList) {
  if (busy.value) return
  props.workflow.selectFile(files[0] ?? null)
  if (input.value) input.value.value = ''
}
watch([busy, downloading, pollingError], async () => {
  await nextTick()
  if (
    active.value &&
    (document.activeElement === document.body ||
      document.activeElement?.matches(':disabled'))
  )
    document
      .getElementById(
        `${props.idPrefix}-${busy.value ? 'upload-title' : downloading.value ? 'preparation' : 'template'}`,
      )
      ?.focus()
})
</script>

<template>
  <AdminWorkspace mode="form">
    <PageHeader
      class="mb-7"
      eyebrow="Товары"
      :title="title"
      :description="description"
    />
    <div class="min-w-0 space-y-5">
      <UiCard :aria-labelledby="`${idPrefix}-preparation`">
        <template #header>
          <h2
            :id="`${idPrefix}-preparation`"
            tabindex="-1"
            class="font-semibold text-gray-500"
          >
            {{ preparationTitle }}
          </h2>
        </template>
        <UiAlert tone="info" live="polite" class="mt-3"><slot /></UiAlert>
        <UiButton
          :id="`${idPrefix}-template`"
          type="button"
          variant="secondary"
          class="mt-4"
          :loading="downloading"
          :disabled="busy"
          @click="downloadTemplate()"
        >
          <Download :size="18" aria-hidden="true" />{{
            downloading ? 'Скачиваем…' : templateLabel
          }}
        </UiButton>
      </UiCard>
      <UiCard :aria-labelledby="`${idPrefix}-upload-title`">
        <template #header>
          <h2
            :id="`${idPrefix}-upload-title`"
            tabindex="-1"
            class="font-semibold text-gray-500"
          >
            {{ uploadTitle }}
          </h2>
        </template>
        <form @submit.prevent="upload">
          <input
            ref="input"
            class="hidden"
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            :aria-label="fileLabel"
            :disabled="busy"
            @change="selectFile"
          />
          <UiFileDropzone
            v-bind="{ [dropzoneAttribute]: '' }"
            label="Выберите или перетащите Excel в эту область"
            drop-label="Отпустите файл Excel для добавления"
            :description="fileDescription"
            format-label="XLSX"
            icon-tone="green"
            :description-id="`${idPrefix}-file-selection`"
            :disabled="busy"
            @choose="input?.click()"
            @files="selectDroppedFile"
          >
            <template #icon
              ><FileSpreadsheet :size="44" :stroke-width="1.4"
            /></template>
          </UiFileDropzone>
          <output
            :id="`${idPrefix}-file-selection`"
            :class="
              file
                ? 'mt-3 block min-w-0 text-sm text-gray-500 [overflow-wrap:anywhere]'
                : 'sr-only'
            "
            aria-live="polite"
          >
            <template v-if="file">
              <span class="block font-semibold">{{ file.name }}</span>
              <span class="mt-1 block text-xs"
                >{{
                  (file.size / 1024).toLocaleString('ru', {
                    maximumFractionDigits: 1,
                  })
                }}
                КБ · Нажмите на область, чтобы заменить файл.</span
              >
            </template>
            <template v-else>Файл не выбран</template>
          </output>
          <UiButton
            type="submit"
            class="mt-4"
            :loading="uploading"
            :disabled="!file || busy"
          >
            <Upload :size="18" aria-hidden="true" />{{
              uploading
                ? 'Загружаем…'
                : busy
                  ? 'Обработка…'
                  : 'Запустить обработку'
            }}
          </UiButton>
          <div v-if="active && uploading" class="mt-4">
            <p role="status" aria-live="polite" class="text-sm text-gray-500">
              Загружаем XLSX-файл…
            </p>
            <UiProgressBar class="mt-3" label="Загрузка XLSX-файла" />
          </div>
          <UiNotification
            v-if="active && busy && !uploading"
            tone="info"
            live="polite"
          >
            Файл обрабатывается в фоне. Можно перейти на другую страницу и
            вернуться в «{{ title }}» за результатом.
          </UiNotification>
        </form>
      </UiCard>
      <UiNotification v-if="active && error">{{ error }}</UiNotification>
      <UiNotification v-if="active && notice" tone="success" live="polite">{{
        notice
      }}</UiNotification>
      <ProductImportStatus
        v-if="result"
        :title-id="`${idPrefix}-result-title`"
        :visible="active"
        :job-status="result.status"
        :failure-count="result.failed_rows"
        status-text="Обработка выполняется"
        :progress="progress"
        :progress-label="progressLabel"
        :busy="busy"
        :polling-error="pollingError"
        failure-tone="error"
        show-pending-summary
        :labels="{
          success: 'Обработка завершена',
          partial: 'Обработка завершена с ошибками',
          failed: 'Обработка не завершена',
        }"
        :background-hint="`Можно перейти на другую страницу и вернуться в «${title}» за результатом.`"
        @retry="poll(result.id)"
      >
        <template #summary>
          <p class="mt-2 text-sm text-gray-500">
            {{ summaryLabel }}: {{ result.processed_rows }} из
            {{ result.total_rows }}. Изменено: {{ result.updated_rows }}.
            Ошибок: {{ result.failed_rows }}.
          </p>
          <UiNotification
            v-if="active && result.status === 'failed' && result.error_message"
            >{{ result.error_message }}</UiNotification
          >
        </template>
        <template #details>
          <UiButton
            v-if="finished && result.has_error_file"
            type="button"
            variant="secondary"
            class="mt-4"
            :loading="downloading"
            @click="downloadTemplate(true)"
          >
            <Download :size="18" aria-hidden="true" />Скачать Excel с ошибками
          </UiButton>
        </template>
      </ProductImportStatus>
    </div>
  </AdminWorkspace>
</template>
