import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import HomePageWorkspace from '../src/features/pages/components/HomePageWorkspace.vue'
import PageBlocksEditor from '../src/features/pages/components/PageBlocksEditor.vue'
import { getHomePage } from '../src/features/homepage/services/homepage'
import { getPage } from '../src/features/pages/services/pages'
import type { HomePageContent } from '../src/features/homepage/types/homepage.types'
import type { ContentPage } from '../src/features/pages/types/page.types'

vi.mock('../src/features/homepage/services/homepage', () => ({
  getHomePage: vi.fn(),
}))
vi.mock('../src/features/pages/services/pages', () => ({ getPage: vi.fn() }))

const home: ContentPage = {
  id: 8,
  title: 'Главная',
  slug: 'home',
  body: '',
  blocks: [],
  is_published: true,
  has_unpublished_changes: false,
  published_at: null,
  created_at: '',
  updated_at: '',
}
const global = { stubs: { PageBlocksEditor: true, teleport: true } }

describe('homepage composition of the shared page editor', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(getHomePage).mockResolvedValue({
      page_id: home.id,
    } as HomePageContent)
    vi.mocked(getPage).mockResolvedValue(home)
  })

  it.each([false, true])(
    'loads the canonical page and forwards saved/pending events (embedded: %s)',
    async (embedded) => {
      const wrapper = mount(HomePageWorkspace, { props: { embedded }, global })
      await nextTick()
      expect(wrapper.text()).toContain('Загрузка главной страницы…')
      await flushPromises()
      expect(getPage).toHaveBeenCalledExactlyOnceWith(home.id)
      const editor = wrapper.findComponent(PageBlocksEditor)
      expect(editor.props('page')).toEqual(home)
      expect(editor.props('showActions')).toBe(!embedded)
      expect(wrapper.find('h1').exists()).toBe(!embedded)
      expect(wrapper.emitted('saved')).toEqual([[home]])
      const saved = {
        ...home,
        title: 'Сохранённая главная',
        has_unpublished_changes: true,
      }
      editor.vm.$emit('pending', true)
      editor.vm.$emit('saved', saved)
      editor.vm.$emit('pending', false)
      await flushPromises()
      expect(wrapper.emitted('pending')).toEqual([[true], [false]])
      expect(wrapper.emitted('saved')).toEqual([[home], [saved]])
      expect(editor.props('page')).toEqual(saved)
      wrapper.unmount()
    },
  )

  it('keeps a failed load retryable without mounting an empty editor', async () => {
    vi.mocked(getPage).mockRejectedValueOnce(
      new Error('Страница временно недоступна'),
    )
    const wrapper = mount(HomePageWorkspace, { global })
    await flushPromises()
    expect(wrapper.text()).toContain('Страница временно недоступна')
    expect(wrapper.findComponent(PageBlocksEditor).exists()).toBe(false)
    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'Повторить загрузку')!
      .trigger('click')
    await flushPromises()
    expect(getPage).toHaveBeenCalledTimes(2)
    expect(wrapper.findComponent(PageBlocksEditor).props('page')).toEqual(home)
    expect(wrapper.text()).not.toContain('Страница временно недоступна')
    wrapper.unmount()
  })
})
