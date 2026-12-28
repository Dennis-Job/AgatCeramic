import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import MediaReferenceField from '../src/features/media/components/MediaReferenceField.vue'
import MediaOptionsSelect from '../src/features/media/components/MediaOptionsSelect.vue'
import type { Media } from '../src/features/media/types/media.types'

const api = vi.hoisted(() => ({
  permissions: ['catalog.manage', 'media.manage'],
  getMedia: vi.fn(),
  getMediaById: vi.fn(),
  uploadMedia: vi.fn(),
}))
vi.mock('../src/stores/auth', () => ({
  useAuthStore: () => ({
    hasPermission: (permission: string) => api.permissions.includes(permission),
  }),
}))
vi.mock('../src/features/media/services/media', () => api)

const documentFile = {
  id: 7,
  kind: 'document',
  title: 'Каталог',
  url: '/catalog.pdf',
  alt: null,
  thumbnail_url: null,
} as Media
const secondFile = { ...documentFile, id: 8, title: 'Инструкция' }
const image = {
  ...documentFile,
  id: 9,
  kind: 'image',
  url: '/tile.png',
  alt: 'Плитка',
} as Media
const page = (data: Media[], current = 1, last = 1) => ({
  data,
  meta: { current_page: current, last_page: last },
})
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: Error) => void
  const promise = new Promise<T>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}
const wrappers: ReturnType<typeof mount>[] = []
function field(
  props: Partial<InstanceType<typeof MediaReferenceField>['$props']> = {},
) {
  const wrapper = mount(MediaReferenceField, {
    props: {
      kind: 'document',
      label: 'Файлы',
      modelValue: [],
      inlineUpload: true,
      ...props,
    },
    attachTo: document.body,
    global: { stubs: { teleport: true } },
  })
  wrappers.push(wrapper)
  return wrapper
}
function button(wrapper: ReturnType<typeof field>, label: string) {
  return wrapper.findAll('button').find((item) => item.text() === label)!
}
async function chooseFile(
  wrapper: ReturnType<typeof field>,
  kind = 'document',
) {
  const input = wrapper.get('input[type="file"]')
  const file =
    kind === 'document'
      ? new File(['%PDF'], 'catalog.pdf', { type: 'application/pdf' })
      : new File(['image'], 'tile.png', { type: 'image/png' })
  Object.defineProperty(input.element, 'files', {
    value: [file],
    configurable: true,
  })
  await input.trigger('change')
  return file
}
beforeEach(() => {
  api.permissions = ['catalog.manage', 'media.manage']
  api.getMedia.mockReset().mockResolvedValue(page([]))
  api.getMediaById.mockReset().mockResolvedValue(documentFile)
  api.uploadMedia.mockReset()
})
afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => {
    if (wrapper.exists()) wrapper.unmount()
  })
  vi.useRealTimers()
})

test('documents preserve attached files through empty search, paginate and emit multiple selection/removal', async () => {
  vi.useFakeTimers()
  api.getMedia
    .mockResolvedValueOnce(page([], 1, 2))
    .mockResolvedValueOnce(page([secondFile], 2))
  const wrapper = field({ modelValue: [7], initialFiles: [documentFile] })
  await flushPromises()
  expect(api.getMediaById).not.toHaveBeenCalled()
  expect(wrapper.text()).toContain('Документы не найдены.')
  expect(wrapper.get('input[type="checkbox"]').element).toHaveProperty(
    'checked',
    true,
  )
  await button(wrapper, 'Показать ещё').trigger('click')
  await flushPromises()
  expect(api.getMedia).toHaveBeenLastCalledWith(
    'document',
    expect.objectContaining({ page: 2 }),
  )
  await wrapper.findAll('input[type="checkbox"]')[1]!.setValue(true)
  expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([[7, 8]])
  await wrapper.setProps({ modelValue: [7, 8] })
  await wrapper.findAll('input[type="checkbox"]')[0]!.setValue(false)
  expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([[8]])
  await wrapper.setProps({ modelValue: [8] })
  await wrapper.get('input[type="search"]').setValue('нет совпадений')
  await vi.advanceTimersByTimeAsync(250)
  await flushPromises()
  expect(api.getMedia).toHaveBeenLastCalledWith(
    'document',
    expect.objectContaining({ page: 1, search: 'нет совпадений' }),
  )
  expect(wrapper.text()).toContain('Инструкция')
  expect(wrapper.get('input[type="checkbox"]').element).toHaveProperty(
    'checked',
    true,
  )
})

test('failed next page retries that page, keeps selection, and returns focus to search at the end', async () => {
  api.getMedia
    .mockResolvedValueOnce(page([documentFile], 1, 2))
    .mockRejectedValueOnce(new Error('Ошибка списка'))
    .mockResolvedValueOnce(page([secondFile], 2))
  const wrapper = field({ modelValue: [7], initialFiles: [documentFile] })
  await flushPromises()
  await button(wrapper, 'Показать ещё').trigger('click')
  await flushPromises()
  expect(wrapper.get('[role="alert"]').text()).toContain('Ошибка списка')
  const retry = button(wrapper, 'Повторить загрузку')
  retry.element.focus()
  await retry.trigger('click')
  await flushPromises()
  expect(api.getMedia).toHaveBeenLastCalledWith(
    'document',
    expect.objectContaining({ page: 2 }),
  )
  expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  expect(wrapper.findAll('input[type="checkbox"]')).toHaveLength(2)
  expect(document.activeElement).toBe(
    wrapper.get('input[type="search"]').element,
  )
})

test.each(['success', 'error'] as const)(
  'old search %s cannot overwrite the latest result or loading state',
  async (outcome) => {
    vi.useFakeTimers()
    const old = deferred<ReturnType<typeof page>>()
    const latest = deferred<ReturnType<typeof page>>()
    api.getMedia
      .mockResolvedValueOnce(page([]))
      .mockReturnValueOnce(old.promise)
      .mockReturnValueOnce(latest.promise)
    const wrapper = field()
    await flushPromises()
    const search = wrapper.get('input[type="search"]')
    await search.setValue('старый')
    await vi.advanceTimersByTimeAsync(250)
    await search.setValue('новый')
    await vi.advanceTimersByTimeAsync(250)
    latest.resolve(page([secondFile]))
    await flushPromises()
    if (outcome === 'success') old.resolve(page([documentFile]))
    else old.reject(new Error('Старая ошибка'))
    await flushPromises()
    expect(wrapper.text()).toContain('Инструкция')
    expect(wrapper.text()).not.toContain('Каталог')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Загрузка файлов…')
  },
)

test('document upload failure retains pending and selection, retry adds one id and cancel clears pending', async () => {
  const upload = deferred<Media>()
  api.uploadMedia
    .mockRejectedValueOnce(new Error('Ошибка PDF'))
    .mockReturnValueOnce(upload.promise)
  const wrapper = field({ modelValue: [7], initialFiles: [documentFile] })
  await flushPromises()
  await chooseFile(wrapper)
  expect(wrapper.emitted('pending')?.at(-1)).toEqual([true])
  await button(wrapper, 'Загрузить и выбрать').trigger('click')
  await flushPromises()
  expect(wrapper.text()).toContain('Ошибка PDF')
  expect(wrapper.emitted('pending')?.at(-1)).toEqual([true])
  expect(wrapper.emitted('uploading')?.at(-1)).toEqual([false])
  await button(wrapper, 'Загрузить и выбрать').trigger('click')
  expect(wrapper.emitted('uploading')?.at(-1)).toEqual([true])
  upload.resolve(secondFile)
  await flushPromises()
  expect(wrapper.emitted('update:modelValue')).toEqual([[[7, 8]]])
  expect(wrapper.emitted('pending')?.at(-1)).toEqual([false])
  expect(wrapper.emitted('uploading')?.at(-1)).toEqual([false])
  await chooseFile(wrapper)
  await button(wrapper, 'Отменить выбор файла').trigger('click')
  expect(wrapper.emitted('pending')?.at(-1)).toEqual([false])
  expect(document.activeElement?.textContent).toContain('Перетащите PDF')
})

test.each(['document', 'image'] as const)(
  'closing %s releases pending/uploading and ignores a late upload',
  async (kind) => {
    const upload = deferred<Media>()
    api.uploadMedia.mockReturnValueOnce(upload.promise)
    const pending = vi.fn()
    const uploading = vi.fn()
    const updated = vi.fn()
    const wrapper = field({
      kind,
      modelValue: kind === 'image' ? null : [],
      onPending: pending,
      onUploading: uploading,
      'onUpdate:modelValue': updated,
    })
    await chooseFile(wrapper, kind)
    if (kind === 'image')
      await wrapper.findAll('input[type="text"]')[1]!.setValue('Плитка')
    await button(wrapper, 'Загрузить и выбрать').trigger('click')
    expect(wrapper.emitted('uploading')?.at(-1)).toEqual([true])
    wrapper.unmount()
    expect(pending).toHaveBeenLastCalledWith(false)
    expect(uploading).toHaveBeenLastCalledWith(false)
    upload.resolve(kind === 'image' ? image : documentFile)
    await flushPromises()
    expect(updated).not.toHaveBeenCalled()
  },
)

test('images use single selection and clearing, custom options retry and fallback preview', async () => {
  const loadOptions = vi
    .fn()
    .mockRejectedValueOnce(new Error('Ошибка списка'))
    .mockResolvedValueOnce([image])
  const wrapper = field({
    kind: 'image',
    modelValue: null,
    inlineUpload: false,
    loadOptions,
    fallbackImageUrl: '/fallback.png',
  })
  await flushPromises()
  await button(wrapper, 'Повторить загрузку').trigger('click')
  await flushPromises()
  expect(loadOptions).toHaveBeenCalledTimes(2)
  expect(wrapper.get('img').attributes('src')).toBe('/fallback.png')
  wrapper.getComponent(MediaOptionsSelect).vm.$emit('update:modelValue', 9)
  wrapper.getComponent(MediaOptionsSelect).vm.$emit('update:modelValue', null)
  expect(wrapper.emitted('update:modelValue')).toEqual([[9], [null]])
  expect(wrapper.find('input[type="checkbox"]').exists()).toBe(false)
})

test('catalog permission allows document selection without upload; restricted field cannot browse', async () => {
  api.permissions = ['catalog.manage']
  api.getMedia.mockResolvedValue(page([documentFile]))
  const wrapper = field()
  await flushPromises()
  expect(wrapper.find('input[type="file"]').exists()).toBe(false)
  await wrapper.get('input[type="checkbox"]').setValue(true)
  expect(wrapper.emitted('update:modelValue')).toEqual([[[7]]])
  api.getMedia.mockClear()
  const restricted = field({ requireManagePermission: true })
  await flushPromises()
  expect(api.getMedia).not.toHaveBeenCalled()
  expect(restricted.find('input[type="search"]').exists()).toBe(false)
})

test('image upload emits one id, requires alt and clears pending only after success', async () => {
  api.uploadMedia.mockResolvedValue(image)
  const wrapper = field({ kind: 'image', modelValue: null })
  const file = await chooseFile(wrapper, 'image')
  await button(wrapper, 'Загрузить и выбрать').trigger('click')
  await flushPromises()
  expect(api.uploadMedia).not.toHaveBeenCalled()
  expect(wrapper.emitted('pending')?.at(-1)).toEqual([true])
  await wrapper.findAll('input[type="text"]')[1]!.setValue('Плитка')
  await button(wrapper, 'Загрузить и выбрать').trigger('click')
  await flushPromises()
  expect(api.uploadMedia).toHaveBeenCalledExactlyOnceWith(
    file,
    'image',
    'tile',
    'Плитка',
  )
  expect(wrapper.emitted('update:modelValue')).toEqual([[9]])
  expect(wrapper.emitted('pending')?.at(-1)).toEqual([false])
  expect(wrapper.emitted('uploading')?.at(-1)).toEqual([false])
})

test('selected-document hydration retries without changing the model', async () => {
  api.getMediaById
    .mockRejectedValueOnce(new Error('Недоступно'))
    .mockResolvedValueOnce(documentFile)
  const wrapper = field({ modelValue: [7] })
  await flushPromises()
  expect(wrapper.text()).toContain('Не удалось загрузить выбранный файл.')
  await button(wrapper, 'Повторить загрузку выбранных файлов').trigger('click')
  await flushPromises()
  expect(wrapper.get('input[type="checkbox"]').element).toHaveProperty(
    'checked',
    true,
  )
  expect(wrapper.emitted('update:modelValue')).toBeUndefined()
})

test('documents with a custom loader retain the search query through loading, error and retry', async () => {
  vi.useFakeTimers()
  const loadOptions = vi
    .fn()
    .mockResolvedValueOnce([])
    .mockRejectedValueOnce(new Error('Ошибка списка'))
    .mockResolvedValueOnce([secondFile])
  const wrapper = field({ loadOptions })
  await flushPromises()
  await wrapper.get('input[type="search"]').setValue('Инструкция')
  await vi.advanceTimersByTimeAsync(250)
  await flushPromises()
  await button(wrapper, 'Повторить загрузку').trigger('click')
  await flushPromises()
  expect(wrapper.get('input[type="search"]').element).toHaveProperty(
    'value',
    'Инструкция',
  )
  expect(wrapper.text()).toContain('Инструкция')
})
