import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import PageSeoEditor from '../src/features/pages/components/PageSeoEditor.vue'
import type { ContentPage } from '../src/features/pages/types/page.types'

describe('page SEO nullable image reference', () => {
  it.each([null, 12])(
    'renders a null URL as an empty input and retains the media reference %s',
    async (mediaId) => {
      const seo: NonNullable<ContentPage['seo']> = {
        title: 'О нас — AgatCeramic',
        description: '',
        og_title: 'О нас — AgatCeramic',
        og_description: '',
        og_image_url: null,
        og_image_media_id: mediaId,
      }
      const wrapper = mount(PageSeoEditor, {
        props: { modelValue: seo },
        global: {
          stubs: {
            MediaImageEditor: {
              template: '<div><slot name="details" /></div>',
            },
          },
        },
      })
      const input = wrapper.findAll('input').at(-1)!
      expect(input.element.value).toBe('')
      expect(seo.og_image_url).toBeNull()
      await input.setValue('/images/about.webp')
      expect(seo.og_image_url).toBe('/images/about.webp')
      expect(seo.og_image_media_id).toBe(mediaId)
      await input.setValue('')
      expect(seo.og_image_url).toBe('')
      await wrapper.setProps({ modelValue: { ...seo, og_image_url: null } })
      expect(input.element.value).toBe('')
      wrapper.unmount()
    },
  )

  it('forwards independent media states and preserves the text while the image changes', () => {
    const seo: NonNullable<ContentPage['seo']> = {
      title: 'Страница',
      description: 'Описание',
      og_title: 'Социальные сети',
      og_description: '',
      og_image_url: '/images/fallback.webp',
      og_image_media_id: null,
    }
    const wrapper = mount(PageSeoEditor, {
      props: { modelValue: seo, disabled: true },
      global: {
        stubs: {
          MediaImageEditor: {
            name: 'MediaImageEditor',
            props: ['modelValue', 'disabled'],
            emits: ['pending', 'uploading', 'update:modelValue'],
            template: '<div />',
          },
        },
      },
    })
    const media = wrapper.findComponent({ name: 'MediaImageEditor' })
    expect(media.props('disabled')).toBe(true)
    media.vm.$emit('pending', true)
    media.vm.$emit('uploading', true)
    media.vm.$emit('update:modelValue', 42)
    media.vm.$emit('uploading', false)
    media.vm.$emit('pending', false)
    expect(wrapper.emitted('pending')).toEqual([[true], [false]])
    expect(wrapper.emitted('uploading')).toEqual([[true], [false]])
    expect(seo).toMatchObject({
      title: 'Страница',
      description: 'Описание',
      og_image_url: '/images/fallback.webp',
      og_image_media_id: 42,
    })
    wrapper.unmount()
  })
})
