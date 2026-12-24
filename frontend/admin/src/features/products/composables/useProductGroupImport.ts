import {
  getProductGroupImport,
  getProductGroupImportErrors,
  getProductGroupImportTemplate,
  uploadProductGroupImport,
} from '../services/products'
import { useProductExcelImport } from './useProductExcelImport'

export function useProductGroupImport(onCompleted: () => void) {
  return useProductExcelImport({
    upload: uploadProductGroupImport,
    getStatus: getProductGroupImport,
    getTemplate: getProductGroupImportTemplate,
    getErrors: getProductGroupImportErrors,
    templateNotice:
      'Выгрузка групп скачана. Измените только нужные строки и загрузите файл.',
    onCompleted,
  })
}
