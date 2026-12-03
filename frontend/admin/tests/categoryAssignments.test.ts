import { beforeEach, expect, test, vi } from 'vitest'
import { useCategoryAssignments } from '../src/features/categories/composables/useCategoryAssignments'
import type { Category } from '../src/features/categories/types/category.types'

const api = vi.hoisted(() => ({
  getAllAttributes: vi.fn(),
  getAllAttributeGroups: vi.fn(),
  getCategoryAttributes: vi.fn(),
  getCategoryAttributeGroups: vi.fn(),
  replaceCategoryAttributeGroups: vi.fn(),
  replaceCategoryAttributes: vi.fn(),
}))
vi.mock('../src/features/attributes/services/attributes', () => api)
vi.mock('../src/features/attribute-groups/services/attributeGroups', () => api)
vi.mock('../src/features/categories/services/categories', () => api)

const category = (id: number) => ({ id, name: `Категория ${id}` }) as Category

beforeEach(() => {
  vi.resetAllMocks()
  api.getAllAttributes.mockResolvedValue([])
  api.getAllAttributeGroups.mockResolvedValue([])
  api.getCategoryAttributes.mockResolvedValue([])
  api.getCategoryAttributeGroups.mockResolvedValue([])
})

test('does not save while assignments are pending or after loading fails', async () => {
  const pending = Promise.withResolvers<never>()
  api.getCategoryAttributes.mockReturnValue(pending.promise)
  const assignments = useCategoryAssignments()
  const opening = assignments.show(category(1))

  await assignments.submit()
  pending.reject(new Error('Ошибка загрузки'))
  await opening
  await assignments.submit()

  expect(api.replaceCategoryAttributeGroups).not.toHaveBeenCalled()
  expect(api.replaceCategoryAttributes).not.toHaveBeenCalled()
  expect(assignments.error.value).toBe('Ошибка загрузки')
})

test('uses the current category assignments even if an earlier load finishes last', async () => {
  const first =
    Promise.withResolvers<Array<{ id: number; is_required: boolean }>>()
  api.getCategoryAttributes
    .mockReturnValueOnce(first.promise)
    .mockResolvedValueOnce([{ id: 20, is_required: true }])
  const assignments = useCategoryAssignments()
  const openingFirst = assignments.show(category(1))
  assignments.close()
  await assignments.show(category(2))
  first.resolve([{ id: 10, is_required: false }])
  await openingFirst
  await assignments.submit()

  expect(api.replaceCategoryAttributeGroups).toHaveBeenCalledExactlyOnceWith(
    2,
    [],
  )
  expect(api.replaceCategoryAttributes).toHaveBeenCalledExactlyOnceWith(2, [
    { id: 20, sort_order: 0, is_required: true },
  ])
})
