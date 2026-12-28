import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import PagesWorkspace from '../src/features/pages/components/PagesWorkspace.vue'
import PageBlocksEditor from '../src/features/pages/components/PageBlocksEditor.vue'
import HomePageWorkspace from '../src/features/pages/components/HomePageWorkspace.vue'
import DraftPreview from '../src/features/content-preview/components/DraftPreview.vue'
import { getPage, getPages } from '../src/features/pages/services/pages'
import type { ContentPage } from '../src/features/pages/types/page.types'

vi.mock('../src/features/pages/services/pages', () => ({
  getPage: vi.fn(),
  getPages: vi.fn(),
  savePage: vi.fn(),
  deletePage: vi.fn(),
  publishPage: vi.fn(),
  unpublishPage: vi.fn(),
}))

const contentPage = (id: number, slug = `page-${id}`): ContentPage => ({
  id,
  title: `Страница ${id}`,
  slug,
  body: '',
  blocks: [],
  is_published: false,
  has_unpublished_changes: false,
  published_at: null,
  created_at: '',
  updated_at: '',
})
const listed = contentPage(2)
const listing = () => ({
  data: [listed],
  meta: { current_page: 1, last_page: 2, per_page: 1, total: 2 },
})

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: Error) => void
  const promise = new Promise<T>((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

async function openWorkspace(query = '?page=2') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/content', component: PagesWorkspace }],
  })
  await router.push(`/content${query}`)
  const wrapper = mount(PagesWorkspace, {
    global: {
      plugins: [router],
      stubs: {
        teleport: true,
        AdminStickyActions: { template: '<div><slot /></div>' },
        PageBlocksEditor: true,
        HomePageWorkspace: true,
        DraftPreview: true,
        PageFormDialog: true,
        ConfirmDialog: true,
      },
    },
  })
  await flushPromises()
  return { wrapper, router }
}

describe('page workspace selection and loading', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(getPages).mockImplementation(async () => listing())
    vi.mocked(getPage).mockImplementation(async (id) => contentPage(id))
  })

  it('uses the listed page without fetching it again and preserves other URL parameters', async () => {
    const { wrapper, router } = await openWorkspace('?page=2&section=pages')
    expect(wrapper.findComponent(PageBlocksEditor).props('page')).toEqual(
      listed,
    )
    expect(getPage).not.toHaveBeenCalled()
    expect(wrapper.get('h1').text()).toBe(listed.title)
    const link = wrapper
      .findAll('a')
      .find((item) => item.text().includes('Главная'))!
    await link.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({
      page: 'home',
      section: 'pages',
    })
    expect(wrapper.findComponent(HomePageWorkspace).exists()).toBe(true)
    expect(wrapper.findComponent(PageBlocksEditor).exists()).toBe(false)
    expect(wrapper.findComponent(DraftPreview).props('slug')).toBe('home')
    wrapper.unmount()
  })

  it('loads a direct URL outside the current list and includes its selected navigation entry', async () => {
    const { wrapper } = await openWorkspace('?page=9')
    expect(getPage).toHaveBeenCalledExactlyOnceWith(9)
    expect(wrapper.findComponent(PageBlocksEditor).props('page')).toEqual(
      contentPage(9),
    )
    const selected = wrapper.findAll('a[aria-current="page"]')
    expect(selected).toHaveLength(1)
    expect(selected[0]!.text()).toContain('Страница 9')
    expect(wrapper.findComponent(DraftPreview).props('slug')).toBe('page-9')
    wrapper.unmount()
  })

  it.each(['resolve', 'reject'] as const)(
    'ignores a stale selected-page %s while the newer request remains loading',
    async (finish) => {
      const old = deferred<ContentPage>()
      const current = deferred<ContentPage>()
      vi.mocked(getPage)
        .mockReturnValueOnce(old.promise)
        .mockReturnValueOnce(current.promise)
      const { wrapper, router } = await openWorkspace('?page=9')
      expect(wrapper.text()).toContain('Загрузка страницы…')
      await router.push('/content?page=10')
      await flushPromises()
      if (finish === 'resolve') old.resolve(contentPage(9))
      else old.reject(new Error('Устаревшая ошибка'))
      await flushPromises()
      expect(wrapper.text()).toContain('Загрузка страницы…')
      expect(wrapper.text()).not.toContain('Устаревшая ошибка')
      expect(wrapper.findComponent(PageBlocksEditor).exists()).toBe(false)
      current.resolve(contentPage(10))
      await flushPromises()
      expect(wrapper.findComponent(PageBlocksEditor).props('page')).toEqual(
        contentPage(10),
      )
      expect(wrapper.text()).not.toContain('Загрузка страницы…')
      wrapper.unmount()
    },
  )

  it('keeps the latest selected page when an older response arrives last', async () => {
    const old = deferred<ContentPage>()
    vi.mocked(getPage)
      .mockReturnValueOnce(old.promise)
      .mockResolvedValueOnce(contentPage(10))
    const { wrapper, router } = await openWorkspace('?page=9')
    await router.push('/content?page=10')
    await flushPromises()
    old.resolve(contentPage(9))
    await flushPromises()
    expect(wrapper.findComponent(PageBlocksEditor).props('page')).toEqual(
      contentPage(10),
    )
    expect(wrapper.get('h1').text()).toBe('Страница 10')
    expect(wrapper.findComponent(DraftPreview).props('slug')).toBe('page-10')
    wrapper.unmount()
  })

  it('preserves the current load error when a previous page succeeds later', async () => {
    const old = deferred<ContentPage>()
    vi.mocked(getPage)
      .mockReturnValueOnce(old.promise)
      .mockRejectedValueOnce(new Error('Текущая страница недоступна'))
    const { wrapper, router } = await openWorkspace('?page=9')
    await router.push('/content?page=10')
    await flushPromises()
    expect(wrapper.text()).toContain('Текущая страница недоступна')
    old.resolve(contentPage(9))
    await flushPromises()
    expect(wrapper.text()).toContain('Текущая страница недоступна')
    expect(wrapper.findComponent(PageBlocksEditor).exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Загрузка страницы…')
    wrapper.unmount()
  })

  it('shows a selected-page failure and retries it through the existing reload action', async () => {
    vi.mocked(getPage).mockRejectedValueOnce(
      new Error('Страница временно недоступна'),
    )
    const { wrapper } = await openWorkspace('?page=9')
    expect(wrapper.text()).toContain('Страница временно недоступна')
    expect(wrapper.findComponent(PageBlocksEditor).exists()).toBe(false)
    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'Повторить загрузку')!
      .trigger('click')
    await flushPromises()
    expect(getPage).toHaveBeenCalledTimes(2)
    expect(wrapper.findComponent(PageBlocksEditor).props('page')).toEqual(
      contentPage(9),
    )
    expect(wrapper.text()).not.toContain('Страница временно недоступна')
    wrapper.unmount()
  })

  it('invalidates an in-flight selected page when switching to home', async () => {
    const old = deferred<ContentPage>()
    vi.mocked(getPage).mockReturnValueOnce(old.promise)
    const { wrapper, router } = await openWorkspace('?page=9')
    await router.push('/content?page=home')
    await flushPromises()
    old.resolve(contentPage(9))
    await flushPromises()
    expect(wrapper.get('h1').text()).toBe('Главная страница')
    expect(wrapper.findComponent(HomePageWorkspace).exists()).toBe(true)
    expect(wrapper.findComponent(PageBlocksEditor).exists()).toBe(false)
    expect(wrapper.findComponent(DraftPreview).props('slug')).toBe('home')
    expect(wrapper.text()).not.toContain('Страница 9')
    wrapper.unmount()
  })

  it('canonicalizes a numeric home-page URL and leaves invalid selection empty', async () => {
    vi.mocked(getPage).mockResolvedValueOnce(contentPage(1, 'home'))
    const { wrapper, router } = await openWorkspace('?page=1&section=pages')
    expect(router.currentRoute.value.query).toEqual({
      page: 'home',
      section: 'pages',
    })
    expect(wrapper.findComponent(HomePageWorkspace).exists()).toBe(true)
    await router.push('/content?page=invalid')
    await flushPromises()
    expect(wrapper.findComponent(PageBlocksEditor).exists()).toBe(false)
    expect(wrapper.findComponent(HomePageWorkspace).exists()).toBe(false)
    expect(wrapper.text()).toContain('Выберите страницу слева')
    expect(getPage).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })
})
