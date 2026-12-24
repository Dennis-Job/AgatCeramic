import {
  getProductPriceStatusImport,
  getProductPriceStatusImportErrors,
  getProductPriceStatusTemplate,
  uploadProductPriceStatusImport,
} from '../services/products'
import { useProductExcelImport } from './useProductExcelImport'

export function useProductPriceStatusImport(onCompleted: () => void) {
  return useProductExcelImport({
    upload: uploadProductPriceStatusImport,
    getStatus: getProductPriceStatusImport,
    getTemplate: getProductPriceStatusTemplate,
    getErrors: getProductPriceStatusImportErrors,
    templateNotice:
      'Шаблон скачан: заполните любые из трёх листов и загрузите файл.',
    onCompleted,
  })
}
