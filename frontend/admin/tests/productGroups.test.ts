import { mount } from '@vue/test-utils'
import { defineComponent, ref } from 'vue'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useProductGroups } from '../src/features/products/composables/useProductGroups'
import type { Attribute } from '../src/features/attributes/types/attribute.types'
import type {
  Product,
  ProductGroup,
} from '../src/features/products/types/product.types'
import { ApiError } from '../src/services/apiError'

const api = vi.hoisted(() => ({
  getProductGroup: vi.fn(),
  lookupProductGroups: vi.fn(),
  saveProductGroup: vi.fn(),
  deleteProductGroup: vi.fn(),
  getProducts: vi.fn(),
}))
vi.mock('../src/features/products/services/productGroups', () => ({
  getProductGroup: api.getProductGroup,
  lookupProductGroups: api.lookupProductGroups,
  saveProductGroup: api.saveProductGroup,
  deleteProductGroup: api.deleteProductGroup,
}))
vi.mock('../src/features/products/services/products', () => ({
  getProducts: api.getProducts,
}))

const product = { id: 7, category_id: 1, brand_id: 2, group: null } as Product
const peer = { ...product, id: 8 }
const attributes = [{ id: 1 }, { id: 2 }] as Attribute[]
function group(id = 5, products = [product, peer]): ProductGroup {
  return {
    id,
    name: `Группа ${id}`,
    code: `group-${id}`,
    axes: [attributes[0]!],
    individual_attributes: [attributes[1]!],
    products,
    created_at: '',
    updated_at: '',
  }
}
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: Error) => void
  const promise = new Promise<T>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}
const wrappers: Array<ReturnType<typeof mount>> = []
function harness(source: Product | null = null) {
  const session = {
    editing: ref<Product | null>(product),
    saving: ref(false),
    error: ref(''),
    success: ref(''),
  }
  const copied = ref(source)
  const onSaved = vi.fn()
  const onChanged = vi.fn(async () => {})
  let groups!: ReturnType<typeof useProductGroups>
  const wrapper = mount(
    defineComponent({
      setup() {
        groups = useProductGroups(session, copied, onSaved, onChanged)
        return () => null
      },
    }),
  )
  wrappers.push(wrapper)
  return { groups, session, copied, onSaved, onChanged, wrapper }
}
async function prepare(
  state: ReturnType<typeof harness>,
  saved: ProductGroup | null = group(),
) {
  state.groups.applyMembership(saved)
  state.groups.prepareDraft(await state.groups.loadDraft(product))
}

beforeEach(() => vi.resetAllMocks())
afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount())
  vi.useRealTimers()
})

test('debounces lookup and keeps only the latest trimmed query', async () => {
  vi.useFakeTimers()
  api.lookupProductGroups.mockResolvedValue([group()])
  const { groups } = harness()
  groups.searchGroups('старый')
  await vi.advanceTimersByTimeAsync(200)
  groups.searchGroups(' новый ')
  await vi.advanceTimersByTimeAsync(249)
  expect(api.lookupProductGroups).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  expect(api.lookupProductGroups).toHaveBeenCalledExactlyOnceWith('новый')
  expect(groups.groupOptions.value.map((option) => option.value)).toEqual([
    '',
    '5',
  ])
  expect(groups.lookupStatus.value).toBe('')
})

test.each(['success', 'error'] as const)(
  'ignores stale lookup %s after the newest empty result',
  async (outcome) => {
    vi.useFakeTimers()
    const old = deferred<ProductGroup[]>()
    api.lookupProductGroups
      .mockReturnValueOnce(old.promise)
      .mockResolvedValueOnce([])
    const { groups } = harness()
    groups.searchGroups('старый')
    await vi.advanceTimersByTimeAsync(250)
    groups.searchGroups('новый')
    await vi.advanceTimersByTimeAsync(250)
    if (outcome === 'success') old.resolve([group()])
    else old.reject(new Error('Старый поиск'))
    await vi.advanceTimersByTimeAsync(0)
    expect(groups.lookupStatus.value).toBe('Группы не найдены.')
    expect(groups.groupOptions.value).toHaveLength(1)
  },
)

test('lookup failure is retryable and reset cancels the queued debounce', async () => {
  vi.useFakeTimers()
  api.lookupProductGroups
    .mockRejectedValueOnce(new Error('Сбой'))
    .mockResolvedValueOnce([group()])
  const { groups } = harness()
  groups.searchGroups('')
  await vi.advanceTimersByTimeAsync(0)
  expect(groups.lookupStatus.value).toContain('Не удалось найти группы')
  groups.searchGroups('')
  await vi.advanceTimersByTimeAsync(0)
  expect(groups.lookupStatus.value).toBe('')
  groups.searchGroups('отменить')
  groups.reset()
  await vi.advanceTimersByTimeAsync(250)
  expect(api.lookupProductGroups).toHaveBeenCalledTimes(2)
  expect(groups.groupOptions.value).toHaveLength(1)
})

test.each(['success', 'error'] as const)(
  'ignores stale selected-group %s without clearing the new loading state',
  async (outcome) => {
    const old = deferred<ProductGroup>()
    const latest = deferred<ProductGroup>()
    api.getProductGroup
      .mockReturnValueOnce(old.promise)
      .mockReturnValueOnce(latest.promise)
    const { groups } = harness()
    const first = groups.selectGroup('5')
    const second = groups.selectGroup('6')
    if (outcome === 'success') old.resolve(group())
    else old.reject(new Error('Старая группа'))
    await first
    expect(groups.selectionLoading.value).toBe(true)
    expect(groups.selectionError.value).toBe('')
    latest.resolve(group(6))
    await second
    expect(groups.selectedGroupId.value).toBe('6')
    expect(groups.selectionLoading.value).toBe(false)
  },
)

test.each(['reset', 'unmount'] as const)(
  'invalidates in-flight lookup and selection on %s',
  async (action) => {
    vi.useFakeTimers()
    const lookup = deferred<ProductGroup[]>()
    const selected = deferred<ProductGroup>()
    api.lookupProductGroups.mockReturnValue(lookup.promise)
    api.getProductGroup.mockReturnValue(selected.promise)
    const { groups, wrapper } = harness()
    groups.searchGroups('старый')
    await vi.advanceTimersByTimeAsync(250)
    const selecting = groups.selectGroup('5')
    if (action === 'reset') groups.reset()
    else wrapper.unmount()
    lookup.resolve([group()])
    selected.reject(new Error('Старый запрос'))
    await selecting
    await vi.advanceTimersByTimeAsync(0)
    expect(groups.groupOptions.value).toHaveLength(1)
    expect(groups.selectedGroupId.value).toBe('')
    expect(groups.selectionError.value).toBe('')
    expect(groups.selectionLoading.value).toBe(false)
  },
)

test('selection failure keeps the draft and can be retried or cancelled to a new group', async () => {
  const state = harness()
  await prepare(state)
  api.getProductGroup
    .mockRejectedValueOnce(new Error('Нет группы'))
    .mockResolvedValueOnce(group(6, [peer]))
  await state.groups.selectGroup('6')
  expect(state.groups.selectedGroupId.value).toBe('5')
  expect(state.groups.selectionError.value).toBe('Нет группы')
  await state.groups.selectGroup('6')
  expect(state.groups.groupProducts.value.map((member) => member.id)).toEqual([
    8, 7,
  ])
  expect(state.groups.groupForm.value.product_ids).toEqual([8])
  expect(state.groups.selectionError.value).toBe('')
  await state.groups.selectGroup('')
  expect(state.groups.groupForm.value.product_ids).toEqual([7])
  expect(state.groups.groupProducts.value).toEqual([product])
  expect(state.groups.currentGroup.value?.id).toBe(5)
})

test('verifies real membership and copies only compatible category and brand', async () => {
  const source = { ...peer, group: { id: 5, name: 'Группа', code: 'group' } }
  const state = harness(source)
  api.getProductGroup.mockResolvedValue(group(5, [peer]))
  expect(await state.groups.loadMembership(product)).toBeNull()
  expect(api.getProductGroup).not.toHaveBeenCalled()
  await prepare(state, null)
  expect(state.groups.groupForm.value.product_ids).toEqual([8, 7])
  expect(state.groups.groupForm.value.individual_attribute_ids).toEqual([2])
  state.copied.value = { ...source, brand_id: 9 }
  await prepare(state, null)
  expect(state.groups.groupForm.value.product_ids).toEqual([7])
  state.copied.value = { ...source, category_id: 9 }
  await prepare(state, null)
  expect(state.groups.groupForm.value.product_ids).toEqual([7])
  api.getProductGroup.mockResolvedValue(group(5, [product]))
  expect(await state.groups.loadMembership(source)).toBeNull()
})

test('retains checked participants across searches and excludes unchecked old results', async () => {
  const state = harness()
  await prepare(state)
  state.groups.groupForm.value.product_ids = [7]
  state.groups.groupSearch.value = 'мозаика'
  const added = { ...product, id: 9 }
  api.getProducts.mockResolvedValue({ data: [product, added] })
  await state.groups.searchGroupProducts()
  expect(api.getProducts).toHaveBeenCalledWith({
    search: 'мозаика',
    category_id: 1,
    brand_id: 2,
    page: 1,
    perPage: 25,
  })
  expect(state.groups.groupProducts.value.map((member) => member.id)).toEqual([
    7, 9,
  ])
  expect(state.groups.groupForm.value.product_ids).toEqual([7])
  state.groups.groupForm.value.product_ids.push(9)
  api.getProducts.mockResolvedValue({ data: [] })
  await state.groups.searchGroupProducts()
  expect(state.groups.groupProducts.value.map((member) => member.id)).toEqual([
    7, 9,
  ])
})

test.each(['success', 'error'] as const)(
  'ignores product-search %s after a reset and product switch',
  async (outcome) => {
    const request = deferred<{ data: Product[] }>()
    api.getProducts.mockReturnValue(request.promise)
    const state = harness()
    await prepare(state)
    const searching = state.groups.searchGroupProducts()
    state.groups.reset()
    const next = { ...product, id: 20 }
    state.session.editing.value = next
    state.groups.prepareDraft(await state.groups.loadDraft(next))
    state.session.error.value = 'Ошибка новой карточки'
    state.session.saving.value = true
    if (outcome === 'success') request.resolve({ data: [peer] })
    else request.reject(new Error('Ошибка старого поиска'))
    await searching
    expect(state.groups.groupProducts.value).toEqual([next])
    expect(state.session.error.value).toBe('Ошибка новой карточки')
    expect(state.session.saving.value).toBe(true)
  },
)

test('validates axes and participant count before saving', async () => {
  const { groups } = harness()
  await groups.saveGroup()
  expect(groups.groupErrors.value.axis_attribute_ids).toEqual([
    'Выберите хотя бы одну характеристику.',
  ])
  groups.groupForm.value.axis_attribute_ids = [1]
  await groups.saveGroup()
  expect(groups.groupErrors.value.product_ids).toEqual([
    'Добавьте минимум два товара.',
  ])
  expect(api.saveProductGroup).not.toHaveBeenCalled()
})

test('keeps unsaved roles on conflict and updates the parent once on retry', async () => {
  const state = harness()
  await prepare(state)
  state.groups.groupForm.value.individual_attribute_ids = [2, 3]
  expect(state.groups.groupRolesPending.value).toBe(true)
  expect(state.groups.attributeScope(3)).toBe('общая для группы')
  const details = { product_ids: ['Товар уже входит в другую группу.'] }
  api.saveProductGroup.mockRejectedValueOnce(
    new ApiError('Конфликт', 409, 'conflict', details),
  )
  await state.groups.saveGroup()
  expect(state.groups.groupErrors.value).toEqual(details)
  expect(state.groups.groupForm.value.individual_attribute_ids).toEqual([2, 3])
  expect(state.session.error.value).toBe('Конфликт')
  expect(state.onChanged).not.toHaveBeenCalled()
  const request = deferred<ProductGroup>()
  api.saveProductGroup.mockReturnValue(request.promise)
  const saving = state.groups.saveGroup()
  await state.groups.saveGroup()
  expect(api.saveProductGroup).toHaveBeenCalledTimes(2)
  request.resolve(group())
  await saving
  expect(state.onSaved).toHaveBeenCalledOnce()
  expect(state.onChanged).toHaveBeenCalledExactlyOnceWith(group())
  expect(state.session.saving.value).toBe(false)
  expect(state.groups.groupErrors.value).toEqual({})
})

test('saving exclusion clears current membership while retaining the edited group', async () => {
  const state = harness()
  await prepare(state)
  const outside = { ...product, id: 9 }
  state.groups.groupForm.value.product_ids = [8, 9]
  api.saveProductGroup.mockResolvedValue(group(5, [peer, outside]))
  await state.groups.saveGroup()
  expect(state.groups.currentGroup.value).toBeNull()
  expect(state.groups.selectedGroupId.value).toBe('5')
  expect(state.onChanged).toHaveBeenCalledExactlyOnceWith(null)
})

test('cancels deletion without a request and preserves confirmation on failure for retry', async () => {
  const state = harness()
  await prepare(state)
  state.groups.requestGroupDeletion()
  expect(state.groups.groupDeleting.value).toBe(true)
  state.groups.closeGroupDeletion()
  expect(state.groups.groupDeleting.value).toBe(false)
  expect(api.deleteProductGroup).not.toHaveBeenCalled()
  state.groups.requestGroupDeletion()
  api.deleteProductGroup.mockRejectedValueOnce(new Error('Нельзя удалить'))
  await state.groups.ungroup()
  expect(state.groups.confirmError.value).toBe('Нельзя удалить')
  expect(state.groups.groupDeleting.value).toBe(true)
  expect(state.groups.currentGroup.value?.id).toBe(5)
  api.deleteProductGroup.mockResolvedValue(undefined)
  await state.groups.ungroup()
  expect(state.groups.currentGroup.value).toBeNull()
  expect(state.groups.selectedGroupId.value).toBe('')
  expect(state.groups.groupForm.value.product_ids).toEqual([7])
  expect(state.groups.groupDeleting.value).toBe(false)
  expect(state.onChanged).toHaveBeenCalledExactlyOnceWith(null)
})

test.each([
  ['save', 'success'],
  ['save', 'error'],
  ['delete', 'success'],
  ['delete', 'error'],
] as const)(
  'ignores stale %s %s after resetting to a different product',
  async (action, outcome) => {
    const state = harness()
    await prepare(state)
    const saved = deferred<ProductGroup>()
    const deleted = deferred<void>()
    api.saveProductGroup.mockReturnValue(saved.promise)
    api.deleteProductGroup.mockReturnValue(deleted.promise)
    state.groups.requestGroupDeletion()
    const pending =
      action === 'save' ? state.groups.saveGroup() : state.groups.ungroup()
    state.groups.reset()
    const next = { ...product, id: 20 }
    state.session.editing.value = next
    state.groups.prepareDraft(await state.groups.loadDraft(next))
    state.session.error.value = 'Ошибка новой карточки'
    state.session.success.value = 'Новая карточка'
    state.session.saving.value = true
    if (action === 'save') {
      if (outcome === 'success') saved.resolve(group())
      else
        saved.reject(
          new ApiError('Старое сохранение', 409, 'conflict', {
            name: ['Старая ошибка'],
          }),
        )
    } else {
      if (outcome === 'success') deleted.resolve()
      else deleted.reject(new Error('Старое удаление'))
    }
    await pending
    expect(state.groups.groupProducts.value).toEqual([next])
    expect(state.groups.groupForm.value.product_ids).toEqual([20])
    expect(state.groups.groupErrors.value).toEqual({})
    expect(state.groups.confirmError.value).toBe('')
    expect(state.session.error.value).toBe('Ошибка новой карточки')
    expect(state.session.success.value).toBe('Новая карточка')
    expect(state.session.saving.value).toBe(true)
    expect(state.onChanged).not.toHaveBeenCalled()
    expect(state.onSaved).not.toHaveBeenCalled()
  },
)
