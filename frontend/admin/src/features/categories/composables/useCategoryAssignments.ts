import { computed, ref } from 'vue'
import { getAllAttributes } from '../../attributes/services/attributes'
import { getAllAttributeGroups } from '../../attribute-groups/services/attributeGroups'
import type { Attribute } from '../../attributes/types/attribute.types'
import type { AttributeGroup } from '../../attribute-groups/types/attributeGroup.types'
import type { Category } from '../types/category.types'
import {
  getCategoryAttributeGroups,
  getCategoryAttributes,
  replaceCategoryAttributeGroups,
  replaceCategoryAttributes,
} from '../services/categories'

export function useCategoryAssignments() {
  const open = ref(false)
  const busy = ref(false)
  const loading = ref(false)
  const ready = ref(false)
  const error = ref('')
  const category = ref<Category | null>(null)
  const attributes = ref<Attribute[]>([])
  const groups = ref<AttributeGroup[]>([])
  const selectedAttributeIds = ref<number[]>([])
  const requiredAttributeIds = ref<number[]>([])
  const selectedGroupIds = ref<number[]>([])
  let loadVersion = 0
  const groupedAttributes = computed(() =>
    groups.value
      .filter((group) => selectedGroupIds.value.includes(group.id))
      .map((group) => ({
        ...group,
        attributes: attributes.value.filter(
          (attribute) => attribute.attribute_group_id === group.id,
        ),
      })),
  )
  const ungroupedAttributes = computed(() =>
    attributes.value.filter(
      (attribute) => attribute.attribute_group_id === null,
    ),
  )
  async function show(value: Category): Promise<void> {
    if (busy.value) return
    const request = ++loadVersion
    category.value = value
    error.value = ''
    ready.value = false
    loading.value = true
    open.value = true
    try {
      const [
        availableAttributes,
        availableGroups,
        assignedAttributes,
        assignedGroups,
      ] = await Promise.all([
        getAllAttributes(),
        getAllAttributeGroups(),
        getCategoryAttributes(value.id),
        getCategoryAttributeGroups(value.id),
      ])
      if (request !== loadVersion) return
      attributes.value = availableAttributes
      groups.value = availableGroups
      selectedAttributeIds.value = assignedAttributes.map((item) => item.id)
      requiredAttributeIds.value = assignedAttributes
        .filter((item) => item.is_required)
        .map((item) => item.id)
      selectedGroupIds.value = assignedGroups.map((item) => item.id)
      ready.value = true
    } catch (reason) {
      if (request !== loadVersion) return
      error.value =
        reason instanceof Error
          ? reason.message
          : 'Не удалось загрузить характеристики категории.'
    } finally {
      if (request === loadVersion) loading.value = false
    }
  }
  function close() {
    if (busy.value) return
    ++loadVersion
    ready.value = false
    loading.value = false
    open.value = false
  }
  function setGroupIds(ids: Array<number | string>): void {
    const previous = selectedGroupIds.value
    selectedGroupIds.value = ids.map(Number)
    const removed = previous.filter(
      (id) => !selectedGroupIds.value.includes(id),
    )
    if (removed.length)
      selectedAttributeIds.value = selectedAttributeIds.value.filter(
        (id) =>
          !removed.includes(
            attributes.value.find((item) => item.id === id)
              ?.attribute_group_id ?? -1,
          ),
      )
    requiredAttributeIds.value = requiredAttributeIds.value.filter((id) =>
      selectedAttributeIds.value.includes(id),
    )
  }
  function setAttributeIds(ids: Array<number | string>): void {
    selectedAttributeIds.value = ids.map(Number)
    requiredAttributeIds.value = requiredAttributeIds.value.filter((id) =>
      selectedAttributeIds.value.includes(id),
    )
  }
  async function submit(): Promise<boolean> {
    if (!open.value || !ready.value || !category.value || busy.value)
      return false
    const categoryId = category.value.id
    const groupPayload = selectedGroupIds.value.map((id, sort_order) => ({
      id,
      sort_order,
    }))
    const attributePayload = selectedAttributeIds.value.map(
      (id, sort_order) => ({
        id,
        sort_order,
        is_required: requiredAttributeIds.value.includes(id),
      }),
    )
    busy.value = true
    error.value = ''
    try {
      await replaceCategoryAttributeGroups(categoryId, groupPayload)
      await replaceCategoryAttributes(categoryId, attributePayload)
      open.value = false
    } catch (reason) {
      error.value =
        reason instanceof Error
          ? reason.message
          : 'Не удалось сохранить характеристики категории.'
    } finally {
      busy.value = false
    }
    return true
  }
  return {
    open,
    busy,
    loading,
    ready,
    error,
    category,
    attributes,
    groups,
    selectedAttributeIds,
    requiredAttributeIds,
    selectedGroupIds,
    groupedAttributes,
    ungroupedAttributes,
    show,
    close,
    setGroupIds,
    setAttributeIds,
    submit,
  }
}
