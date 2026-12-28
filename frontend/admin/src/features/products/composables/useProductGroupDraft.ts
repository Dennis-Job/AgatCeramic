import { computed, ref, type Ref } from 'vue'
import { getProductGroup } from '../services/productGroups'
import type {
  Product,
  ProductGroup,
  ProductGroupPayload,
} from '../types/product.types'
import type { ProductEditorSession } from '../types/productEditor.types'

function emptyGroup(productIds: number[] = []): ProductGroupPayload {
  return {
    name: '',
    code: '',
    axis_attribute_ids: [],
    individual_attribute_ids: [],
    product_ids: productIds,
  }
}

export function useProductGroupDraft(
  { editing, saving }: ProductEditorSession,
  copiedFromProduct: Readonly<Ref<Product | null>>,
) {
  const groupProducts = ref<ProductGroup['products']>([])
  const currentGroup = ref<ProductGroup | null>(null)
  const selectedGroup = ref<ProductGroup | null>(null)
  const selectedGroupId = computed(() => String(selectedGroup.value?.id ?? ''))
  const selectionLoading = ref(false)
  const selectionError = ref('')
  let selectionRequest = 0
  const groupErrors = ref<Record<string, string[]>>({})
  const groupForm = ref<ProductGroupPayload>(emptyGroup())
  const groupRolesPending = computed(() => {
    const group = currentGroup.value
    if (!group || selectedGroupId.value !== String(group.id)) return false
    const sameIds = (draft: number[], saved: number[]) =>
      draft.length === saved.length && draft.every((id) => saved.includes(id))
    return (
      !sameIds(
        groupForm.value.axis_attribute_ids,
        group.axes.map((a) => a.id),
      ) ||
      !sameIds(
        groupForm.value.individual_attribute_ids,
        (group.individual_attributes ?? []).map((a) => a.id),
      )
    )
  })
  function attributeScope(id: number): string {
    const group = currentGroup.value
    if (!group) return ''
    if (group.axes.some((a) => a.id === id)) return 'для выбора варианта'
    if (group.individual_attributes?.some((a) => a.id === id))
      return 'индивидуальная'
    return 'общая для группы'
  }

  function fillGroup(group: ProductGroup | null, id: number) {
    selectedGroup.value = group
    groupForm.value = group
      ? {
          name: group.name,
          code: group.code,
          axis_attribute_ids: group.axes.map((a) => a.id),
          individual_attribute_ids: (group.individual_attributes ?? []).map(
            (a) => a.id,
          ),
          product_ids: group.products.map((p) => p.id),
        }
      : emptyGroup([id])
  }

  async function loadMembership(product: Product) {
    if (!product.group) return null
    const group = await getProductGroup(product.group.id)
    return group.products.some((member) => member.id === product.id)
      ? group
      : null
  }

  function applyMembership(group: ProductGroup | null) {
    currentGroup.value = group
  }

  async function loadDraft(product: Product) {
    const source = currentGroup.value ? null : copiedFromProduct.value
    const compatibleSource =
      source &&
      source.category_id === product.category_id &&
      source.brand_id === product.brand_id
        ? source
        : null
    return {
      product,
      source: compatibleSource,
      sourceGroup: compatibleSource
        ? await loadMembership(compatibleSource)
        : null,
    }
  }

  function prepareDraft({
    product,
    source,
    sourceGroup,
  }: Awaited<ReturnType<typeof loadDraft>>) {
    const group = currentGroup.value ?? sourceGroup
    fillGroup(group, product.id)
    groupProducts.value = group?.products ?? [product]
    if (source) {
      groupProducts.value = sourceGroup
        ? [...sourceGroup.products, product]
        : [source, product]
      groupForm.value.product_ids = groupProducts.value.map(
        (member) => member.id,
      )
    }
  }

  function invalidateSelection() {
    selectionRequest++
    selectionLoading.value = false
  }
  function reset() {
    invalidateSelection()
    selectionError.value = ''
    currentGroup.value = null
    selectedGroup.value = null
    groupProducts.value = []
    groupForm.value = emptyGroup()
    groupErrors.value = {}
  }
  async function selectGroup(id: string) {
    const product = editing.value
    if (!product || saving.value) return
    const request = ++selectionRequest
    selectionError.value = ''
    if (id === selectedGroupId.value) {
      selectionLoading.value = false
      return
    }
    selectionLoading.value = Boolean(id)
    try {
      const group = !id
        ? null
        : currentGroup.value?.id === Number(id)
          ? currentGroup.value
          : await getProductGroup(Number(id))
      if (request !== selectionRequest) return
      fillGroup(group, product.id)
      groupProducts.value = group?.products.some(
        (member) => member.id === product.id,
      )
        ? group.products
        : [...(group?.products ?? []), product]
      groupErrors.value = {}
    } catch (reason) {
      if (request === selectionRequest)
        selectionError.value =
          reason instanceof Error
            ? reason.message
            : 'Не удалось загрузить группу.'
    } finally {
      if (request === selectionRequest) selectionLoading.value = false
    }
  }

  return {
    groupProducts,
    currentGroup,
    selectedGroup,
    selectedGroupId,
    selectionLoading,
    selectionError,
    groupErrors,
    groupForm,
    groupRolesPending,
    attributeScope,
    fillGroup,
    loadMembership,
    applyMembership,
    loadDraft,
    prepareDraft,
    selectGroup,
    reset,
    invalidateSelection,
  }
}
