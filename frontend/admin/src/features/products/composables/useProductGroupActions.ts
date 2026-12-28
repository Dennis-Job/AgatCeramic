import { ref } from 'vue'
import { ApiError } from '../../../services/apiError'
import { deleteProductGroup, saveProductGroup } from '../services/productGroups'
import type { ProductGroup, ProductGroupSummary } from '../types/product.types'
import type { ProductEditorSession } from '../types/productEditor.types'
import type { useProductGroupDraft } from './useProductGroupDraft'

export function useProductGroupActions(
  { editing, saving, error, success }: ProductEditorSession,
  {
    currentGroup,
    selectedGroupId,
    groupForm,
    groupProducts,
    groupErrors,
    selectionLoading,
    fillGroup,
  }: ReturnType<typeof useProductGroupDraft>,
  removeGroup: (id: number) => void,
  onSaved: () => void,
  onChanged: (group: ProductGroupSummary | null) => Promise<void>,
) {
  const confirmError = ref('')
  const groupDeleting = ref(false)
  let actionRequest = 0
  let actionPending = false

  function invalidateActions() {
    actionRequest++
    if (actionPending) saving.value = false
    actionPending = false
  }

  function requestGroupDeletion() {
    confirmError.value = ''
    groupDeleting.value = true
  }
  function validateGroup() {
    groupErrors.value = {}
    if (!groupForm.value.axis_attribute_ids.length)
      groupErrors.value.axis_attribute_ids = [
        'Выберите хотя бы одну характеристику.',
      ]
    if (groupForm.value.product_ids.length < 2)
      groupErrors.value.product_ids = ['Добавьте минимум два товара.']
    return !Object.keys(groupErrors.value).length
  }

  function applySavedGroup(saved: ProductGroup, productId: number) {
    if (saved.products.some((member) => member.id === productId))
      currentGroup.value = saved
    else if (currentGroup.value?.id === saved.id) currentGroup.value = null
    groupProducts.value = saved.products
    fillGroup(saved, productId)
  }

  async function saveGroup() {
    const product = editing.value
    if (!product || saving.value || selectionLoading.value) return
    error.value = ''
    if (!validateGroup()) return
    const request = ++actionRequest
    const isCurrent = () =>
      request === actionRequest && editing.value?.id === product.id
    actionPending = true
    saving.value = true
    try {
      const saved = await saveProductGroup(
        selectedGroupId.value ? Number(selectedGroupId.value) : null,
        groupForm.value,
      )
      if (!isCurrent()) return
      applySavedGroup(saved, product.id)
      success.value = 'Группа вариантов сохранена.'
      onSaved()
      await onChanged(currentGroup.value)
    } catch (reason) {
      if (!isCurrent()) return
      if (reason instanceof ApiError) groupErrors.value = reason.details
      error.value =
        reason instanceof Error
          ? reason.message
          : 'Не удалось сохранить группу.'
    } finally {
      if (request === actionRequest) {
        actionPending = false
        saving.value = false
      }
    }
  }

  async function ungroup() {
    const product = editing.value
    if (
      !product ||
      !selectedGroupId.value ||
      saving.value ||
      selectionLoading.value
    )
      return
    const id = Number(selectedGroupId.value)
    const request = ++actionRequest
    const isCurrent = () =>
      request === actionRequest && editing.value?.id === product.id
    actionPending = true
    saving.value = true
    confirmError.value = ''
    try {
      await deleteProductGroup(id)
      if (!isCurrent()) return
      if (currentGroup.value?.id === id) currentGroup.value = null
      removeGroup(id)
      groupProducts.value = [product]
      fillGroup(null, product.id)
      groupDeleting.value = false
      success.value = 'Группа удалена.'
      await onChanged(currentGroup.value)
    } catch (reason) {
      if (isCurrent())
        confirmError.value =
          reason instanceof Error
            ? reason.message
            : 'Не удалось удалить группу.'
    } finally {
      if (request === actionRequest) {
        actionPending = false
        saving.value = false
      }
    }
  }
  function closeGroupDeletion() {
    confirmError.value = ''
    groupDeleting.value = false
  }

  return {
    confirmError,
    groupDeleting,
    saveGroup,
    ungroup,
    requestGroupDeletion,
    closeGroupDeletion,
    invalidateActions,
  }
}
