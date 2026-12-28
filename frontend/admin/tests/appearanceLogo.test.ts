import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, expect, test, vi } from 'vitest'
import MediaImageEditor from '../src/features/media/components/MediaImageEditor.vue'
import MediaImageViewer from '../src/features/media/components/MediaImageViewer.vue'
import MediaOptionsSelect from '../src/features/media/components/MediaOptionsSelect.vue'

const state = vi.hoisted(() => ({
  permissions: [] as string[],
  getMedia: vi.fn(),
  getMediaById: vi.fn(),
  uploadMedia: vi.fn(),
}))
vi.mock('../src/stores/auth', () => ({
  useAuthStore: () => ({
    hasPermission: (permission: string) =>
      state.permissions.includes(permission),
  }),
}))
vi.mock('../src/features/media/services/media', () => ({
  getMedia: state.getMedia,
  getMediaById: state.getMediaById,
  uploadMedia: state.uploadMedia,
}))

beforeEach(() => {
  state.permissions = ['content.manage']
  state.getMedia.mockReset().mockResolvedValue({
    data: [],
    meta: { current_page: 1, last_page: 1 },
  })
  state.getMediaById.mockReset().mockRejectedValue(new Error('Файл недоступен'))
  state.uploadMedia.mockReset()
})

function editor(modelValue: number | null = null, restricted = true) {
  return mount(MediaImageEditor, {
    props: {
      label: 'Логотип сайта',
      modelValue,
      requireManagePermission: restricted,
    },
    global: { stubs: { UiDialog: true, teleport: true } },
  })
}

test('content editors cannot select, clear or upload a restricted logo and an empty value does not request media', async () => {
  const wrapper = editor()
  await flushPromises()
  expect(state.getMedia).not.toHaveBeenCalled()
  expect(state.getMediaById).not.toHaveBeenCalled()
  expect(wrapper.find('input[type="file"]').exists()).toBe(false)
  expect(wrapper.find('input[type="checkbox"]').exists()).toBe(false)
  expect(wrapper.text()).not.toContain('Выбрать из загруженных')
  expect(wrapper.text()).toContain(
    'Выбор и загрузка доступны сотруднику с правом управления медиа.',
  )
  wrapper.unmount()
})

test('content editors can still see the selected logo without acquiring media controls', async () => {
  state.getMediaById.mockResolvedValue({
    id: 7,
    kind: 'image',
    title: 'Логотип',
    alt: 'AgatCeramic',
    url: '/logo.png',
    thumbnail_url: '/logo-small.png',
  })
  const wrapper = editor(7)
  await flushPromises()
  expect(state.getMediaById).toHaveBeenCalledWith(7, expect.any(AbortSignal))
  expect(state.getMedia).not.toHaveBeenCalled()
  expect(wrapper.find('img').attributes('src')).toBe('/logo-small.png')
  expect(wrapper.text()).not.toContain('Выбрать из загруженных')
  expect(wrapper.find('input[type="checkbox"]').exists()).toBe(false)
  wrapper.unmount()
})

test('the existing unrestricted image editor keeps content-editor library access', async () => {
  const wrapper = editor(null, false)
  await flushPromises()
  expect(state.getMedia).not.toHaveBeenCalled()
  expect(wrapper.text()).toContain('Выбрать из загруженных')
  expect(wrapper.find('input[type="file"]').exists()).toBe(false)
  await wrapper
    .findAll('button')
    .find((button) => button.text() === 'Выбрать из загруженных')!
    .trigger('click')
  await wrapper.get('button[aria-label="Логотип сайта"]').trigger('click')
  await flushPromises()
  expect(state.getMedia).toHaveBeenCalledWith('image', {
    page: 1,
    search: '',
    signal: expect.any(AbortSignal),
  })
  wrapper.unmount()
})

test('a page source image has one preview and an explicit source choice; unavailable media never falls back to a different photo', async () => {
  state.permissions = ['content.manage', 'media.manage']
  const wrapper = editor()
  await wrapper.setProps({
    fallbackUrl: '/images/about.webp',
    fallbackAlt: 'Образцы материалов',
    compact: true,
  })
  await flushPromises()
  expect(wrapper.findAll('img')).toHaveLength(1)
  expect(wrapper.find('img').attributes('src')).toBe(
    'http://localhost:3000/images/about.webp',
  )
  expect(wrapper.find('img').attributes('alt')).toBe('Образцы материалов')
  expect(wrapper.text()).toContain('Исходное изображение')
  expect(wrapper.find('input[type="checkbox"]').exists()).toBe(false)
  expect(wrapper.text()).not.toContain('Без изображения')
  await wrapper.setProps({ modelValue: 99 })
  await flushPromises()
  expect(wrapper.text()).toContain('Использовать исходное изображение')
  expect(wrapper.find('img').exists()).toBe(false)
  expect(wrapper.text()).toContain('Выбран файл #99. Предпросмотр недоступен.')
  await wrapper.setProps({ modelValue: null })
  expect(wrapper.find('img').attributes('src')).toBe(
    'http://localhost:3000/images/about.webp',
  )
  wrapper.unmount()
})

test('a disabled image editor ignores dropped files without entering a pending state', async () => {
  state.permissions = ['content.manage', 'media.manage']
  const wrapper = editor()
  await wrapper.setProps({ disabled: true })
  await flushPromises()
  wrapper
    .findComponent({ name: 'UiFileDropzone' })
    .vm.$emit('files', [
      new File(['photo'], 'photo.webp', { type: 'image/webp' }),
    ])
  await flushPromises()
  expect(wrapper.text()).not.toContain('Название файла')
  expect(wrapper.emitted('pending')).toBeUndefined()
  expect(state.uploadMedia).not.toHaveBeenCalled()
  wrapper.unmount()
})

test('a pending local file blocks an already open library and cancellation restores selection', async () => {
  state.permissions = ['media.manage']
  const wrapper = editor(7)
  await flushPromises()
  await wrapper
    .findAll('button')
    .find((button) => button.text() === 'Выбрать из загруженных')!
    .trigger('click')
  const dropzone = wrapper.findComponent({ name: 'UiFileDropzone' })
  dropzone.vm.$emit('files', [
    new File(['image'], 'tile.png', { type: 'image/png' }),
  ])
  await flushPromises()
  expect(wrapper.emitted('pending')?.at(-1)).toEqual([true])
  expect(wrapper.findComponent(MediaOptionsSelect).props('disabled')).toBe(true)
  wrapper.findComponent(MediaOptionsSelect).vm.$emit('update:modelValue', 9)
  await flushPromises()
  expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  await wrapper
    .findAll('button')
    .find((button) => button.text() === 'Отменить выбор файла')!
    .trigger('click')
  expect(wrapper.emitted('pending')?.at(-1)).toEqual([false])
  expect(wrapper.findComponent(MediaOptionsSelect).props('disabled')).toBe(
    false,
  )
  expect(wrapper.find('input[type="checkbox"]').element).toHaveProperty(
    'checked',
    false,
  )
  wrapper.unmount()
})

test('unmounting clears the parent pending, uploading and preview states', async () => {
  state.permissions = ['media.manage']
  const pending = vi.fn()
  const uploading = vi.fn()
  const previewOpen = vi.fn()
  const wrapper = mount(MediaImageEditor, {
    props: {
      label: 'Изображение',
      modelValue: null,
      onPending: pending,
      onUploading: uploading,
      onPreviewOpen: previewOpen,
    },
    global: { stubs: { UiDialog: true, teleport: true } },
  })
  wrapper
    .findComponent({ name: 'UiFileDropzone' })
    .vm.$emit('files', [new File(['image'], 'tile.png', { type: 'image/png' })])
  await flushPromises()
  expect(pending).toHaveBeenLastCalledWith(true)
  wrapper.unmount()
  expect(pending).toHaveBeenLastCalledWith(false)
  expect(uploading).toHaveBeenLastCalledWith(false)
  expect(previewOpen).toHaveBeenLastCalledWith(false)
})

test('read-only selected-image errors remain visible and retryable', async () => {
  const wrapper = editor(7)
  await flushPromises()
  expect(wrapper.text()).toContain('Не удалось загрузить выбранный файл.')
  state.getMediaById.mockResolvedValue({
    id: 7,
    kind: 'image',
    url: '/logo.png',
    alt: 'Логотип',
  })
  await wrapper
    .findAll('button')
    .find((button) => button.text() === 'Повторить загрузку')!
    .trigger('click')
  await flushPromises()
  expect(wrapper.find('img').attributes('src')).toBe('/logo.png')
  expect(wrapper.text()).not.toContain('Не удалось загрузить выбранный файл.')
  wrapper.unmount()
})

test('viewer reports image errors and retries on reopening without changing the source', async () => {
  const wrapper = mount(MediaImageViewer, {
    props: {
      open: true,
      image: { url: '/image.png', alt: 'Белая плитка' },
      label: 'Изображение',
    },
    global: {
      stubs: { teleport: true, UiDialog: { template: '<div><slot /></div>' } },
    },
  })
  await wrapper.get('img').trigger('error')
  expect(wrapper.text()).toContain('Не удалось загрузить изображение.')
  expect(wrapper.find('img').exists()).toBe(false)
  await wrapper.setProps({ open: false })
  await wrapper.setProps({ open: true })
  expect(wrapper.get('img').attributes('src')).toBe('/image.png')
  await wrapper
    .get('button[aria-label="Закрыть просмотр изображения"]')
    .trigger('click')
  expect(wrapper.emitted('close')).toHaveLength(1)
  wrapper.unmount()
})
