import type { Route } from '@playwright/test'
import AxeBuilder from './approvedAccessibility'
import { expect, test } from './fixtures'
import type { Banner } from '../src/features/banners/types/banner.types'
import type { Slider } from '../src/features/sliders/types/slider.types'

for (const width of [320, 640, 768, 1024, 1280]) {
  test(`banner search keeps current results and selected banners at ${width}px`, async ({
    page,
    browserIssueGuard,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    const banner: Banner = {
      id: 10,
      title: 'Выбранный баннер',
      eyebrow: null,
      description: null,
      image_url: null,
      legacy_image_url: null,
      image_media_id: null,
      image_alt: '',
      link_label: null,
      link_url: null,
      is_published: true,
      created_at: '',
      updated_at: '',
    }
    const found = { ...banner, id: 11, title: 'Найденная мозаика' }
    const unrelated = { ...banner, id: 12, title: 'Исходный список' }
    let slider: Slider = {
      id: 7,
      name: 'Общий слайдер',
      slug: 'shared',
      is_published: false,
      banners: [banner],
      created_at: '',
      updated_at: '',
    }
    const content = {
      id: 7,
      title: 'Материалы',
      slug: 'materials',
      body: '',
      blocks: [
        { id: 'hero', type: 'hero', enabled: true, data: { slider_id: 7 } },
      ],
      is_published: false,
      has_unpublished_changes: false,
      published_at: null,
      created_at: '',
      updated_at: '',
    }
    const pending: Route[] = []
    const writes: number[][] = []
    browserIssueGuard.allowApiError(422, '/api/v1/admin/sliders/banner-options')
    await page.route('**/sanctum/csrf-cookie', (route) =>
      route.fulfill({ status: 204 }),
    )
    await page.route('**/api/v1/**', (route) => {
      const path = new URL(route.request().url()).pathname
      if (path.endsWith('/admin/auth/me'))
        return route.fulfill({
          json: {
            data: {
              id: 1,
              name: 'Редактор',
              email: 'editor@example.test',
              status: 'active',
              permissions: ['content.manage'],
            },
          },
        })
      if (path.endsWith('/admin/sliders/banner-options')) {
        pending.push(route)
        return
      }
      if (path.endsWith('/admin/sliders/7')) {
        const payload = route.request().postDataJSON()
        writes.push(payload.banner_ids)
        slider = { ...slider, ...payload, banners: [banner, found] }
        return route.fulfill({ json: { data: slider } })
      }
      if (path.endsWith('/admin/sliders') || path.endsWith('/admin/pages'))
        return route.fulfill({
          json: {
            data: path.endsWith('/admin/sliders') ? [slider] : [content],
            meta: { current_page: 1, last_page: 1, per_page: 25, total: 1 },
          },
        })
      if (path.endsWith('/admin/pages/7'))
        return route.fulfill({ json: { data: content } })
      return route.fulfill({ status: 404 })
    })

    async function nextSearch() {
      await expect.poll(() => pending.length).toBeGreaterThan(0)
      return pending.shift()!
    }

    async function answer(route: Route, banners: Banner[], error = '') {
      const received = page.waitForResponse(
        (response) => response.url() === route.request().url(),
      )
      await route.fulfill({
        status: error ? 422 : 200,
        json: error ? { error: { message: error } } : { data: banners },
      })
      await (await received).finished()
      // Let the browser consume the body and Vue render before checking stale data.
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      )
    }

    await page.goto('/content?page=7')
    const opener = page.getByRole('button', {
      name: 'Настроить слайдер и порядок баннеров',
    })
    await opener.click()
    const dialog = page.getByRole('dialog', { name: 'Редактировать слайдер' })
    const search = dialog.getByRole('textbox', {
      name: 'Найти баннер по названию',
    })
    const initial = await nextSearch()
    await search.fill('мозаика')
    await search.press('Enter')
    const latest = await nextSearch()
    expect(new URL(latest.request().url()).searchParams.get('q')).toBe(
      'мозаика',
    )
    await expect(dialog.getByText('Поиск баннеров…')).toBeVisible()
    await answer(latest, [found])
    await answer(initial, [unrelated])
    await expect(dialog.getByText(found.title, { exact: true })).toBeVisible()
    await expect(dialog.getByText(unrelated.title)).toHaveCount(0)
    await expect(dialog.getByText('1. Выбранный баннер')).toBeVisible()
    await dialog
      .getByRole('button', { name: `Добавить баннер ${found.title}` })
      .click()

    await search.fill('нет совпадений')
    await dialog.getByRole('button', { name: 'Найти', exact: true }).click()
    await answer(await nextSearch(), [])
    await expect(dialog.getByText('Баннеры не найдены.')).toBeVisible()
    await expect(dialog.getByText('2. Найденная мозаика')).toBeVisible()

    await search.fill('ошибка')
    await dialog.getByRole('button', { name: 'Найти', exact: true }).click()
    await answer(await nextSearch(), [], 'Повторите поиск.')
    await expect(dialog.getByRole('alert')).toHaveText('Повторите поиск.')
    await search.press('Enter')
    await answer(await nextSearch(), [found])
    await expect(dialog.getByRole('alert')).toHaveCount(0)
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      ),
    ).toBe(false)
    await page.screenshot({
      path: test.info().outputPath(`slider-search-${width}.png`),
      fullPage: true,
      animations: 'disabled',
    })
    await dialog.getByRole('button', { name: 'Сохранить', exact: true }).click()
    await expect(dialog).not.toBeVisible()
    expect(writes).toEqual([[10, 11]])

    await opener.click()
    await expect(search).toHaveValue('')
    const closedSearch = await nextSearch()
    await page.keyboard.press('Escape')
    await expect(dialog).not.toBeVisible()
    await expect(opener).toBeFocused()
    await opener.click()
    const reopenedSearch = await nextSearch()
    await answer(closedSearch, [], 'Ошибка закрытого редактора.')
    await expect(dialog.getByText('Поиск баннеров…')).toBeVisible()
    await expect(dialog.getByRole('alert')).toHaveCount(0)
    await answer(reopenedSearch, [found])
    await expect(dialog.getByText('1. Выбранный баннер')).toBeVisible()
    await expect(dialog.getByText('2. Найденная мозаика')).toBeVisible()
    await expect(
      dialog.getByRole('button', { name: `Добавить баннер ${found.title}` }),
    ).toBeDisabled()
    await search.focus()
    await page.keyboard.press('Tab')
    await expect(
      dialog.getByRole('button', { name: 'Найти', exact: true }),
    ).toBeFocused()
  })
}
