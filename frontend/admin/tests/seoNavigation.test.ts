import { expect, test } from 'vitest'
import { visibleNavigation } from '../src/layouts/navigation'

test('SEO appears with its own permission independent of catalog access', () => {
  const seo = (permission: string) =>
    visibleNavigation((value) => value === permission).find(
      (section) => section.link?.path === '/seo',
    )

  expect(seo('seo.manage')?.link?.to).toBe('/seo')
  expect(seo('catalog.manage')).toBeUndefined()
})
