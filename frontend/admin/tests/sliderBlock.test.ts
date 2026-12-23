import { beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, ref } from 'vue'
import { useSliderBlock } from '../src/features/pages/composables/useSliderBlock'
import { useSliders } from '../src/features/sliders/composables/useSliders'
import {
  getBannerOptions,
  getSliders,
  saveSlider,
} from '../src/features/sliders/services/sliders'
import { saveBanner } from '../src/features/banners/services/banners'
import type { Banner } from '../src/features/banners/types/banner.types'
import type { Slider } from '../src/features/sliders/types/slider.types'

vi.mock('../src/features/sliders/services/sliders', () => ({
  getSliders: vi.fn(),
  saveSlider: vi.fn(),
  getBannerOptions: vi.fn().mockResolvedValue([]),
  deleteSlider: vi.fn(),
}))
vi.mock('../src/features/banners/services/banners', () => ({
  saveBanner: vi.fn(),
  getBanners: vi.fn(),
  deleteBanner: vi.fn(),
}))

const banner: Banner = {
  id: 5,
  title: 'Общий баннер',
  eyebrow: null,
  description: null,
  image_url: '/media/5.webp',
  legacy_image_url: null,
  image_media_id: 5,
  image_alt: 'Керамическая плитка',
  link_label: null,
  link_url: null,
  is_published: true,
  created_at: '',
  updated_at: '',
}
const slider: Slider = {
  id: 2,
  name: 'Главный',
  slug: 'home',
  is_published: true,
  banners: [banner],
  created_at: '',
  updated_at: '',
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: Error) => void
  const promise = new Promise<T>((success, failure) => {
    resolve = success
    reject = failure
  })
  return { promise, resolve, reject }
}

describe.each([
  ['standalone', () => useSliders()],
  ['contextual', () => useSliderBlock(() => 2, vi.fn()).sliders],
] as const)('%s banner search', (_name, createState) => {
  beforeEach(() => vi.clearAllMocks())

  it.each(['success', 'failure'] as const)(
    'ignores stale %s after the newest search succeeds',
    async (result) => {
      const stale = deferred<Banner[]>()
      vi.mocked(getBannerOptions).mockReturnValueOnce(stale.promise)
      const state = createState()
      state.openEditor(slider)
      vi.mocked(getBannerOptions).mockResolvedValueOnce([banner])
      await state.searchBanners('Общий')
      if (result === 'success') stale.resolve([])
      else stale.reject(new Error('Устаревшая ошибка'))
      await stale.promise.catch(() => {})
      expect(state.options.value).toEqual([banner])
      expect(state.optionsError.value).toBe('')
      expect(state.optionsLoading.value).toBe(false)
      expect(state.selectedBanners.value).toEqual([banner])
      expect(state.form.value.banner_ids).toEqual([5])
    },
  )

  it.each(['success', 'failure'] as const)(
    'keeps the newest search loading after stale %s',
    async (result) => {
      const stale = deferred<Banner[]>()
      const latest = deferred<Banner[]>()
      vi.mocked(getBannerOptions)
        .mockReturnValueOnce(stale.promise)
        .mockReturnValueOnce(latest.promise)
      const state = createState()
      state.openEditor()
      const searching = state.searchBanners('Нет совпадений')
      if (result === 'success') stale.resolve([banner])
      else stale.reject(new Error('Устаревшая ошибка'))
      await stale.promise.catch(() => {})
      expect(state.options.value).toEqual([])
      expect(state.optionsError.value).toBe('')
      expect(state.optionsLoading.value).toBe(true)
      latest.reject(new Error('Ошибка актуального поиска'))
      await searching
      expect(state.optionsError.value).toBe('Ошибка актуального поиска')
      expect(state.optionsLoading.value).toBe(false)
      await state.searchBanners('Повтор')
      expect(state.optionsError.value).toBe('')
    },
  )

  it.each(['close', 'reopen', 'dispose'] as const)(
    'invalidates pending searches on %s',
    async (action) => {
      const stale = deferred<Banner[]>()
      const scope = effectScope()
      const state = scope.run(createState)!
      vi.mocked(getBannerOptions).mockResolvedValueOnce([banner])
      state.openEditor(slider)
      await Promise.resolve()
      vi.mocked(getBannerOptions).mockReturnValueOnce(stale.promise)
      const searching = state.searchBanners('Старый поиск')
      if (action === 'close') state.closeEditor()
      if (action === 'reopen') state.openEditor(null)
      if (action === 'dispose') scope.stop()
      await Promise.resolve()
      expect(state.options.value).toEqual([])
      expect(state.optionsError.value).toBe('')
      expect(state.optionsLoading.value).toBe(false)
      stale.resolve([banner])
      await searching
      expect(state.options.value).toEqual([])
      expect(state.optionsLoading.value).toBe(false)
      scope.stop()
    },
  )

  it.each(['success', 'failure'] as const)(
    'preserves the latest error after stale %s',
    async (result) => {
      const stale = deferred<Banner[]>()
      vi.mocked(getBannerOptions).mockReturnValueOnce(stale.promise)
      const state = createState()
      state.openEditor()
      vi.mocked(getBannerOptions).mockRejectedValueOnce(
        new Error('Актуальная ошибка'),
      )
      await state.searchBanners('Поиск')
      if (result === 'success') stale.resolve([banner])
      else stale.reject(new Error('Устаревшая ошибка'))
      await stale.promise.catch(() => {})
      expect(state.options.value).toEqual([])
      expect(state.optionsError.value).toBe('Актуальная ошибка')
      expect(state.optionsLoading.value).toBe(false)
    },
  )

  it.each(['close', 'dispose'] as const)(
    'ignores rejected searches after %s',
    async (action) => {
      const stale = deferred<Banner[]>()
      const scope = effectScope()
      const state = scope.run(createState)!
      vi.mocked(getBannerOptions).mockReturnValueOnce(stale.promise)
      state.openEditor()
      if (action === 'close') state.closeEditor()
      else scope.stop()
      stale.reject(new Error('Ошибка после закрытия'))
      await stale.promise.catch(() => {})
      expect(state.options.value).toEqual([])
      expect(state.optionsError.value).toBe('')
      expect(state.optionsLoading.value).toBe(false)
      scope.stop()
    },
  )

  it('invalidates searches when a consumer closes the editor after saving', async () => {
    const stale = deferred<Banner[]>()
    vi.mocked(getBannerOptions).mockReturnValueOnce(stale.promise)
    const state = createState()
    state.openEditor(slider)
    state.editorOpen.value = false
    stale.reject(new Error('Ошибка после сохранения'))
    await stale.promise.catch(() => {})
    expect(state.optionsError.value).toBe('')
    expect(state.optionsLoading.value).toBe(false)
  })
})

describe('contextual slider editor', () => {
  beforeEach(() => vi.clearAllMocks())

  it('loads later pages so an existing reference remains editable', async () => {
    vi.mocked(getSliders)
      .mockResolvedValueOnce({
        data: [],
        meta: { current_page: 1, last_page: 2, per_page: 25, total: 26 },
      })
      .mockResolvedValueOnce({
        data: [slider],
        meta: { current_page: 2, last_page: 2, per_page: 25, total: 26 },
      })
    const state = useSliderBlock(() => 2, vi.fn())
    await state.load()
    expect(getSliders).toHaveBeenCalledTimes(2)
    expect(state.selected.value).toEqual(slider)
  })

  it('requires explicit discard of dirty dialog changes', () => {
    const state = useSliderBlock(() => 2, vi.fn())
    state.openSlider(slider)
    expect(state.dirty.value).toBe(false)
    state.sliders.form.value.name = 'Несохранённый заголовок'
    state.requestClose('slider')
    expect(state.sliders.editorOpen.value).toBe(true)
    expect(state.discarding.value).toBe('slider')
    expect(state.dirty.value).toBe(true)
    state.discard()
    expect(state.sliders.editorOpen.value).toBe(false)
    expect(state.dirty.value).toBe(false)
    expect(saveSlider).not.toHaveBeenCalled()
  })

  it('guards selected upload files even before the banner payload changes', async () => {
    const state = useSliderBlock(() => 2, vi.fn())
    state.openBanner(banner)
    state.mediaPending.value = true
    expect(state.dirty.value).toBe(true)
    state.requestClose('banner')
    expect(state.discarding.value).toBe('banner')
    expect(state.banners.editorOpen.value).toBe(true)
    await state.submitBanner()
    expect(saveBanner).not.toHaveBeenCalled()
    expect(state.banners.formError.value).toContain('Загрузите выбранный файл')
    state.discard()
    expect(state.dirty.value).toBe(false)
  })

  it('refuses close and save while a media upload is running', async () => {
    const state = useSliderBlock(() => 2, vi.fn())
    state.openBanner(banner)
    state.mediaUploading.value = true
    expect(state.busy.value).toBe(true)
    expect(state.dirty.value).toBe(true)
    state.requestClose('banner')
    expect(state.discarding.value).toBeNull()
    expect(state.banners.editorOpen.value).toBe(true)
    await state.submitBanner()
    expect(saveBanner).not.toHaveBeenCalled()
  })

  it('keeps failed saves editable and reports in-flight writes as dirty', async () => {
    let reject!: (reason: Error) => void
    vi.mocked(saveSlider).mockReturnValueOnce(
      new Promise((_resolve, fail) => {
        reject = fail
      }),
    )
    const select = vi.fn()
    const state = useSliderBlock(() => 2, select)
    state.openSlider(slider)
    state.sliders.form.value.name = 'Новый заголовок'
    const saving = state.submitSlider()
    expect(state.dirty.value).toBe(true)
    state.requestClose('slider')
    expect(state.discarding.value).toBeNull()
    reject(new Error('Ошибка сохранения'))
    await saving
    expect(state.sliders.editorOpen.value).toBe(true)
    expect(state.sliders.formError.value).toBe('Ошибка сохранения')
    expect(state.sliders.form.value.name).toBe('Новый заголовок')
    expect(select).not.toHaveBeenCalled()
  })

  it('updates a reused banner in every cached slider without changing the page selection', async () => {
    const updated = { ...banner, title: 'Исправленный общий баннер' }
    vi.mocked(saveBanner).mockResolvedValueOnce(updated)
    const select = vi.fn()
    const state = useSliderBlock(() => 2, select)
    state.items.value = [slider, { ...slider, id: 3 }]
    state.openBanner(banner)
    state.banners.form.value.title = updated.title
    await state.submitBanner()
    expect(
      state.items.value.every(
        (item) => item.banners[0]?.title === updated.title,
      ),
    ).toBe(true)
    expect(state.banners.editorOpen.value).toBe(false)
    expect(select).not.toHaveBeenCalled()
  })

  it('creates a reusable banner but attaches it only after explicit slider save', async () => {
    const created = { ...banner, id: 6, title: 'Новый баннер' }
    vi.mocked(saveBanner).mockResolvedValueOnce(created)
    vi.mocked(saveSlider).mockResolvedValueOnce({
      ...slider,
      banners: [banner, created],
    })
    const id = ref<number | null>(2)
    const select = vi.fn((value: number) => {
      id.value = value
    })
    const state = useSliderBlock(() => id.value, select)
    state.items.value = [slider]
    state.openBanner(null)
    state.banners.form.value.title = created.title
    await state.submitBanner()
    expect(saveSlider).not.toHaveBeenCalled()
    expect(state.sliders.form.value.banner_ids).toEqual([5, 6])
    expect(state.dirty.value).toBe(true)
    await state.submitSlider()
    expect(saveSlider).toHaveBeenCalledWith(
      2,
      expect.objectContaining({ banner_ids: [5, 6] }),
    )
    expect(state.dirty.value).toBe(false)
    expect(state.selected.value?.banners).toHaveLength(2)
  })
})
