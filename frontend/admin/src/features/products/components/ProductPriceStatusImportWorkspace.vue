<script setup lang="ts">
import ProductExcelImportWorkspace from './ProductExcelImportWorkspace.vue'
import { useProductPriceStatusImport } from '../composables/useProductPriceStatusImport'

const workflow = useProductPriceStatusImport(() => {})
</script>

<template>
  <ProductExcelImportWorkspace
    :workflow="workflow"
    id-prefix="price-status"
    title="Цены и статусы"
    description="Массовое изменение цены, активности и распродажи из Excel."
    preparation-title="1. Скачайте и заполните шаблон"
    template-label="Скачать шаблон Excel"
    upload-title="2. Загрузите заполненный файл"
    file-label="Заполненный файл цен и статусов"
    file-description="XLSX до 10 МБ. Строки с ошибками не помешают обработать остальные."
    progress-label="Ход обработки файла"
    summary-label="Обработано"
    dropzone-attribute="data-price-status-excel-dropzone"
  >
    «Цены»: SKU, новая и необязательная старая цена. «Активность» и
    «Распродажа»: SKU и выбор «Да» или «Нет». Листы можно оставлять пустыми;
    характеристики, названия, остатки и категории этот файл не меняет.
  </ProductExcelImportWorkspace>
</template>
