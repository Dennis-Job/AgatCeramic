import { effectScope } from 'vue'
import { beforeEach, expect, test, vi } from 'vitest'
import { useInlineMediaUpload } from '../src/features/media/composables/useInlineMediaUpload'
import type { Media } from '../src/features/media/types/media.types'

const api = vi.hoisted(() => ({ uploadMedia: vi.fn() }))
vi.mock('../src/features/media/services/media', () => api)
beforeEach(() => {
  api.uploadMedia.mockReset()
})

const image = { id: 7, kind: 'image' } as Media
const file = new File(['image'], 'tile.png', { type: 'image/png' })

test('image upload preserves the pending file after failure and selects once on retry', async () => {
  const uploaded = vi.fn()
  const scope = effectScope()
  const upload = scope.run(() => useInlineMediaUpload('image', uploaded))!
  upload.chooseFile(file)
  await upload.upload()
  expect(api.uploadMedia).not.toHaveBeenCalled()
  expect(upload.error.value).toBe('Укажите название и описание изображения.')
  upload.alt.value = 'Белая плитка'
  api.uploadMedia.mockRejectedValueOnce(new Error('Ошибка загрузки'))
  await upload.upload()
  expect(upload.file.value).toBe(file)
  expect(upload.error.value).toBe('Ошибка загрузки')
  expect(uploaded).not.toHaveBeenCalled()
  api.uploadMedia.mockResolvedValueOnce(image)
  await upload.upload()
  expect(api.uploadMedia).toHaveBeenLastCalledWith(
    file,
    'image',
    'tile',
    'Белая плитка',
  )
  expect(uploaded).toHaveBeenCalledExactlyOnceWith(image)
  expect(upload.file.value).toBeNull()
  expect(upload.alt.value).toBe('')
  expect(upload.success.value).toContain('Файл загружен и выбран.')
  scope.stop()
})

test.each(['success', 'error'] as const)(
  'disposing during upload releases the local file and ignores late %s',
  async (outcome) => {
    let resolve!: (media: Media) => void
    let reject!: (reason: Error) => void
    api.uploadMedia.mockReturnValue(
      new Promise<Media>((yes, no) => {
        resolve = yes
        reject = no
      }),
    )
    const uploaded = vi.fn()
    const scope = effectScope()
    const upload = scope.run(() => useInlineMediaUpload('image', uploaded))!
    upload.chooseFile(file)
    upload.alt.value = 'Белая плитка'
    const pending = upload.upload()
    await upload.upload()
    expect(api.uploadMedia).toHaveBeenCalledTimes(1)
    scope.stop()
    expect(upload.file.value).toBeNull()
    expect(upload.title.value).toBe('')
    expect(upload.alt.value).toBe('')
    if (outcome === 'success') resolve(image)
    else reject(new Error('Поздняя ошибка'))
    await pending
    expect(uploaded).not.toHaveBeenCalled()
    expect(upload.success.value).toBe('')
    expect(upload.error.value).toBe('')
  },
)
