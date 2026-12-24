<script setup lang="ts">
import ProductExcelImportWorkspace from './ProductExcelImportWorkspace.vue'
import { useProductGroupImport } from '../composables/useProductGroupImport'

const workflow = useProductGroupImport(() => {})
</script>

<template>
  <ProductExcelImportWorkspace
    :workflow="workflow"
    id-prefix="group-import"
    title="Объединить товары"
    description="Объединение товаров в группы вариантов и управление их составом из Excel."
    preparation-title="1. Скачайте актуальную выгрузку"
    template-label="Скачать Excel с группами"
    upload-title="2. Загрузите отредактированный файл"
    file-label="Файл Excel для импорта групп вариантов"
    file-description="XLSX до 10 МБ. Если в файле есть ошибка, изменения из него не применяются."
    progress-label="Ход обработки групп"
    summary-label="Обработано групп"
    dropzone-attribute="data-group-import-excel-dropzone"
  >
    На листе «Группы» выберите действие: создать, изменить или расформировать.
    На листе «Состав» укажите полный итоговый список SKU для создаваемой или
    изменяемой группы. Товар можно перенести между группами одним файлом. В
    колонках «Ось» выберите параметры выбора покупателя, а в колонках
    «Индивидуальная» — характеристики, которые могут отличаться без участия в
    выборе, например данные упаковки. Остальные характеристики общие: их
    значения должны совпадать.
  </ProductExcelImportWorkspace>
</template>
