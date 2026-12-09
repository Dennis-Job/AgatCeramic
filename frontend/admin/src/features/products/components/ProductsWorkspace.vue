<script setup lang="ts">
import { computed, ref } from 'vue'
import { Plus } from '@lucide/vue'
import AdminWorkspace from '../../../components/shared/AdminWorkspace.vue'
import PageHeader from '../../../components/shared/PageHeader.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiNotification from '../../../components/ui/UiNotification.vue'
import { useAuthStore } from '../../../stores/auth'
import { useProductCatalogOptions } from '../composables/useProductCatalogOptions'
import { useProductEditor } from '../composables/useProductEditor'
import { useProductList } from '../composables/useProductList'
import ProductDownloadMenu from './ProductDownloadMenu.vue'
import ProductEditor from './ProductEditor.vue'
import ProductList from './ProductList.vue'
import ProductListControls from './ProductListControls.vue'

const auth = useAuthStore()
const canManage = computed(() => auth.hasPermission('catalog.manage'))
const canManageImports = computed(() => auth.hasPermission('imports.manage'))
const catalog = useProductCatalogOptions()
// Keep one mutation lock and one notice across the list and its dialogs.
const saving = ref(false)
const list = useProductList(catalog, saving)
const {
  products,
  pagination,
  error,
  loading,
  filters,
  filterCategoryOptions,
  filterBrandOptions,
  activityOptions,
  saleOptions,
  filterCountsLoading,
  filterCountsError,
  productCountUnavailable,
  productCountLabel,
  hasActiveFilters,
  filterResultStatus,
  sortStatus,
  sort,
  direction,
  deleting,
  deletingProduct,
  confirmError,
} = list
const editor = useProductEditor({
  catalog,
  canManage,
  error,
  saving,
  refreshList: list.refreshAfterMutation,
  updateThumbnail: list.updateThumbnail,
})
const { opened, open, openPhotos, cloneProduct } = editor
</script>

<template>
  <AdminWorkspace mode="list" :aria-busy="loading">
    <template #intro>
      <PageHeader class="mb-5" title="Товары">
        <template #actions>
          <ProductDownloadMenu v-if="canManageImports" />
          <UiButton v-if="canManage" type="button" @click="open()"
            ><Plus :size="18" aria-hidden="true" />Добавить товар</UiButton
          >
        </template>
      </PageHeader>
    </template>

    <UiNotification v-if="error && !opened">{{ error }}</UiNotification>
    <ProductListControls
      :filters="filters"
      :filter-category-options="filterCategoryOptions"
      :filter-brand-options="filterBrandOptions"
      :activity-options="activityOptions"
      :sale-options="saleOptions"
      :filter-counts-loading="filterCountsLoading"
      :filter-counts-error="filterCountsError"
      :product-count-unavailable="productCountUnavailable"
      :product-count-label="productCountLabel"
      :has-active-filters="hasActiveFilters"
      :sort="sort"
      :direction="direction"
      :loading="loading"
      @change-filter="list.updateFilter"
      @reset-filters="list.resetFilters"
      @set-sort="list.setSort"
    />
    <ProductList
      :products="products"
      :pagination="pagination"
      :loading="loading"
      :can-manage="canManage"
      :filter-result-status="filterResultStatus"
      :sort-status="sortStatus"
      :sort="sort"
      :direction="direction"
      :delete-open="Boolean(deleting)"
      :delete-busy="deletingProduct"
      :delete-error="confirmError"
      @change-sort="list.changeSort"
      @change-page="list.load"
      @edit="open"
      @photos="openPhotos"
      @clone="cloneProduct"
      @request-delete="list.requestProductDeletion"
      @close-delete="list.closeProductDeletion"
      @confirm-delete="list.removeProduct"
    />
    <ProductEditor :state="editor" />
  </AdminWorkspace>
</template>
