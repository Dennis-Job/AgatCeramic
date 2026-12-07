import { beforeEach, expect, test, vi } from 'vitest'
import { useCategoryAssignments } from '../src/features/categories/composables/useCategoryAssignments'
import type { Category } from '../src/features/categories/types/category.types'
import { ApiError } from '../src/services/apiError'

const api = vi.hoisted(() => ({
  getAllAttributes: vi.fn(),
  getAllAttributeGroups: vi.fn(),
  getCategoryAssignments: vi.fn(),
  replaceCategoryAssignments: vi.fn(),
}))
vi.mock('../src/features/attributes/services/attributes', () => api)
vi.mock('../src/features/attribute-groups/services/attributeGroups', () => api)
vi.mock('../src/features/categories/services/categories', () => api)

const category = (id: number) => ({ id, name: `Категория ${id}` }) as Category

beforeEach(() => {
  vi.resetAllMocks()
  api.getAllAttributes.mockResolvedValue([])
  api.getAllAttributeGroups.mockResolvedValue([])
  api.getCategoryAssignments.mockResolvedValue({
    revision: 'original',
    attributes: [],
    attribute_groups: [],
  })
})

test('does not save while assignments are pending or after loading fails', async () => {
  const pending = Promise.withResolvers<never>()
  api.getCategoryAssignments.mockReturnValue(pending.promise)
  const assignments = useCategoryAssignments()
  const opening = assignments.show(category(1))

  await assignments.submit()
  pending.reject(new Error('Ошибка загрузки'))
  await opening
  await assignments.submit()

  expect(api.replaceCategoryAssignments).not.toHaveBeenCalled()
  expect(assignments.error.value).toBe('Ошибка загрузки')
})

test('uses the current category assignments even if an earlier load finishes last', async () => {
  const first = Promise.withResolvers<{
    revision: string
    attributes: Array<{ id: number; is_required: boolean }>
    attribute_groups: Array<{ id: number }>
  }>()
  api.getCategoryAssignments
    .mockReturnValueOnce(first.promise)
    .mockResolvedValueOnce({
      revision: 'second',
      attributes: [{ id: 20, is_required: true }],
      attribute_groups: [{ id: 30 }],
    })
  const assignments = useCategoryAssignments()
  const openingFirst = assignments.show(category(1))
  assignments.close()
  await assignments.show(category(2))
  first.resolve({
    revision: 'first',
    attributes: [{ id: 10, is_required: false }],
    attribute_groups: [],
  })
  await openingFirst
  await assignments.submit()

  expect(api.replaceCategoryAssignments).toHaveBeenCalledExactlyOnceWith(2, {
    revision: 'second',
    attribute_groups: [{ id: 30, sort_order: 0 }],
    attributes: [{ id: 20, sort_order: 0, is_required: true }],
  })
})

test('preserves the draft on a failed write and allows retry', async () => {
  const pending = Promise.withResolvers<void>()
  api.replaceCategoryAssignments.mockReturnValueOnce(pending.promise)
  const assignments = useCategoryAssignments()
  await assignments.show(category(1))
  assignments.setGroupIds([30])
  assignments.setAttributeIds([20])

  const saving = assignments.submit()
  expect(assignments.busy.value).toBe(true)
  expect(await assignments.submit()).toBe(false)
  expect(api.replaceCategoryAssignments).toHaveBeenCalledTimes(1)
  pending.reject(new Error('Ошибка сохранения'))
  expect(await saving).toBe(false)
  expect(assignments.open.value).toBe(true)
  expect(assignments.error.value).toBe('Ошибка сохранения')
  expect(assignments.selectedGroupIds.value).toEqual([30])
  expect(assignments.selectedAttributeIds.value).toEqual([20])

  expect(await assignments.submit()).toBe(true)
  expect(assignments.open.value).toBe(false)
})

test('blocks a stale draft until the editor is reopened with fresh assignments', async () => {
  api.replaceCategoryAssignments.mockRejectedValueOnce(
    new ApiError('Конфликт', 409, 'category_assignments_conflict'),
  )
  const assignments = useCategoryAssignments()
  await assignments.show(category(1))
  assignments.setGroupIds([30])

  expect(await assignments.submit()).toBe(false)
  expect(assignments.conflicted.value).toBe(true)
  expect(assignments.open.value).toBe(true)
  expect(assignments.selectedGroupIds.value).toEqual([30])
  expect(await assignments.submit()).toBe(false)
  expect(api.replaceCategoryAssignments).toHaveBeenCalledTimes(1)

  assignments.close()
  api.getCategoryAssignments.mockResolvedValueOnce({
    revision: 'fresh',
    attributes: [],
    attribute_groups: [{ id: 40 }],
  })
  await assignments.show(category(1))
  expect(assignments.conflicted.value).toBe(false)
  expect(await assignments.submit()).toBe(true)
  expect(api.replaceCategoryAssignments).toHaveBeenLastCalledWith(1, {
    revision: 'fresh',
    attributes: [],
    attribute_groups: [{ id: 40, sort_order: 0 }],
  })
})
