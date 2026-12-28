import { computed, ref } from 'vue'
import { sortByLabel } from '../../../utils/alphabetical'
import { lookupProductGroups } from '../services/productGroups'
import { getProducts } from '../services/products'
import type { ProductGroupSummary } from '../types/product.types'
import type { ProductEditorSession } from '../types/productEditor.types'
import type { useProductGroupDraft } from './useProductGroupDraft'

export function useProductGroupSearch(
  { editing, saving, error }: ProductEditorSession,
  {
    currentGroup,
    selectedGroup,
    groupProducts,
    groupForm,
    selectionLoading,
  }: ReturnType<typeof useProductGroupDraft>,
) {
  const matches = ref<ProductGroupSummary[]>([])
  const lookupStatus = ref('')
  const groupSearch = ref('')
  let lookupTimer: ReturnType<typeof setTimeout> | undefined
  let lookupRequest = 0
  let productRequest = 0
  let searchingProducts = false
  const groupOptions = computed(() => {
    const options = new Map(matches.value.map((group) => [group.id, group]))
    for (const group of [currentGroup.value, selectedGroup.value]) {
      if (group) options.set(group.id, group)
    }
    return [
      { value: '', label: 'Новая группа' },
      ...sortByLabel(
        Array.from(options.values(), (group) => ({
          value: String(group.id),
          label: `${group.name} · ${group.code}`,
        })),
      ),
    ]
  })

  function searchGroups(query: string) {
    clearTimeout(lookupTimer)
    const request = ++lookupRequest
    matches.value = []
    lookupStatus.value = 'Поиск групп…'
    lookupTimer = setTimeout(
      async () => {
        try {
          const found = await lookupProductGroups(query.trim())
          if (request !== lookupRequest) return
          matches.value = found
          lookupStatus.value = found.length ? '' : 'Группы не найдены.'
        } catch {
          if (request === lookupRequest)
            lookupStatus.value =
              'Не удалось найти группы. Измените запрос или откройте список снова.'
        }
      },
      query.trim() ? 250 : 0,
    )
  }

  function invalidateRequests() {
    lookupRequest++
    productRequest++
    clearTimeout(lookupTimer)
    if (searchingProducts) saving.value = false
    searchingProducts = false
  }
  function reset() {
    invalidateRequests()
    matches.value = []
    lookupStatus.value = ''
    groupSearch.value = ''
  }
  function removeGroup(id: number) {
    matches.value = matches.value.filter((group) => group.id !== id)
  }
  async function searchGroupProducts() {
    const product = editing.value
    if (!product || saving.value || selectionLoading.value) return
    const request = ++productRequest
    searchingProducts = true
    saving.value = true
    error.value = ''
    const isCurrent = () =>
      request === productRequest && editing.value?.id === product.id
    try {
      const found = (
        await getProducts({
          search: groupSearch.value || undefined,
          category_id: product.category_id,
          brand_id: product.brand_id ?? undefined,
          page: 1,
          perPage: 25,
        })
      ).data
      if (!isCurrent()) return
      const selected = groupProducts.value.filter((item) =>
        groupForm.value.product_ids.includes(item.id),
      )
      groupProducts.value = [
        ...selected,
        ...found.filter(
          (item) => !selected.some((member) => member.id === item.id),
        ),
      ]
    } catch (reason) {
      if (isCurrent())
        error.value =
          reason instanceof Error ? reason.message : 'Не удалось найти товары.'
    } finally {
      if (request === productRequest) {
        searchingProducts = false
        saving.value = false
      }
    }
  }
  return {
    groupOptions,
    groupSearch,
    lookupStatus,
    searchGroups,
    searchGroupProducts,
    reset,
    invalidateRequests,
    removeGroup,
  }
}
