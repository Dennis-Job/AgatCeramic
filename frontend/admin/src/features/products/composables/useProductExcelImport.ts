import { computed } from 'vue'
import type { ProductImport } from '../types/product.types'
import { calculateImportProgress } from '../utils/importProgress'
import { validateXlsxImport } from '../validation/importFiles'
import { useFileImport } from './useFileImport'

type Download = { blob: Blob; filename: string }
type ExcelImportOptions = {
  upload: (file: File) => Promise<ProductImport>
  getStatus: (id: number) => Promise<ProductImport>
  getTemplate: () => Promise<Download>
  getErrors: (id: number) => Promise<Download>
  templateNotice: string
  onCompleted: () => void
}

export function useProductExcelImport(options: ExcelImportOptions) {
  const workflow = useFileImport({
    ...options,
    validate: validateXlsxImport,
    uploadError: 'Не удалось загрузить XLSX-файл.',
  })
  const progress = computed(() =>
    calculateImportProgress(
      workflow.result.value?.status,
      workflow.result.value?.processed_rows ?? 0,
      workflow.result.value?.total_rows ?? 0,
      workflow.uploading.value,
    ),
  )

  async function downloadTemplate(errors = false) {
    const result = workflow.result.value
    if (errors && !result?.has_error_file) return
    await workflow.download(
      () =>
        errors && result ? options.getErrors(result.id) : options.getTemplate(),
      errors ? 'Отчёт с ошибками скачан.' : options.templateNotice,
      'Не удалось скачать файл.',
      true,
    )
  }

  return { ...workflow, progress, downloadTemplate }
}
