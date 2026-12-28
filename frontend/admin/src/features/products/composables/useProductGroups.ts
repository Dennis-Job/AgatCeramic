import { onBeforeUnmount, type Ref } from 'vue'
import type { Product, ProductGroupSummary } from '../types/product.types'
import type { ProductEditorSession } from '../types/productEditor.types'
import { useProductGroupDraft } from './useProductGroupDraft'
import { useProductGroupSearch } from './useProductGroupSearch'
import { useProductGroupActions } from './useProductGroupActions'

export function useProductGroups(
  session: ProductEditorSession,
  copiedFromProduct: Readonly<Ref<Product | null>>,
  onSaved: () => void,
  onChanged: (group: ProductGroupSummary | null) => Promise<void>,
) {
  const draft = useProductGroupDraft(session, copiedFromProduct)
  const search = useProductGroupSearch(session, draft)
  const actions = useProductGroupActions(
    session,
    draft,
    search.removeGroup,
    onSaved,
    onChanged,
  )

  function invalidateRequests() {
    actions.invalidateActions()
    search.invalidateRequests()
    draft.invalidateSelection()
  }
  function reset() {
    actions.invalidateActions()
    actions.closeGroupDeletion()
    search.reset()
    draft.reset()
  }
  onBeforeUnmount(invalidateRequests)

  return {
    groupProducts: draft.groupProducts,
    selectedGroupId: draft.selectedGroupId,
    groupErrors: draft.groupErrors,
    groupForm: draft.groupForm,
    currentGroup: draft.currentGroup,
    selectionLoading: draft.selectionLoading,
    groupOptions: search.groupOptions,
    groupSearch: search.groupSearch,
    lookupStatus: search.lookupStatus,
    searchGroups: search.searchGroups,
    searchGroupProducts: search.searchGroupProducts,
    groupRolesPending: draft.groupRolesPending,
    attributeScope: draft.attributeScope,
    selectionError: draft.selectionError,
    loadMembership: draft.loadMembership,
    applyMembership: draft.applyMembership,
    loadDraft: draft.loadDraft,
    prepareDraft: draft.prepareDraft,
    selectGroup: draft.selectGroup,
    groupDeleting: actions.groupDeleting,
    confirmError: actions.confirmError,
    saveGroup: actions.saveGroup,
    ungroup: actions.ungroup,
    requestGroupDeletion: actions.requestGroupDeletion,
    closeGroupDeletion: actions.closeGroupDeletion,
    reset,
  }
}
