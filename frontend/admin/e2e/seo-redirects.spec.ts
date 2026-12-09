import AxeBuilder from './approvedAccessibility'
import { mockAdminBaseline } from './adminBaselineApi'
import { expect, test, type Page } from './fixtures'

type Paths = { source_path: string; target_path: string }
type Rule = Paths & { id: number }

const endpoint = '/api/v1/admin/seo/redirects'
const original = {
  id: 1,
  source_path: '/legacy/old-tiles',
  target_path: '/category/tiles',
}
const addButton = (page: Page) =>
  page.getByRole('button', { name: 'Добавить редирект' })
const redirectTab = (page: Page) =>
  page.getByRole('tab', { name: 'Редирект', exact: true })

async function mockRedirects(
  page: Page,
  rules: Rule[] = [original],
  permissions = ['seo.manage'],
) {
  await mockAdminBaseline(page)
  await page.route('**/api/v1/admin/auth/me', (route) =>
    route.fulfill({
      json: {
        data: { id: 1, name: 'Менеджер', status: 'active', permissions },
      },
    }),
  )
  let nextId = Math.max(0, ...rules.map((rule) => rule.id)) + 1
  const writes: Array<{ method: string; id: number | null; data?: Paths }> = []
  const conditions = { failList: false, failSave: false }
  await page.route(
    (url) =>
      url.pathname === endpoint || url.pathname.startsWith(`${endpoint}/`),
    (route) => {
      const request = route.request()
      const url = new URL(request.url())
      const id = Number(url.pathname.slice(endpoint.length + 1)) || null
      const method = request.method()
      if (method === 'GET') {
        if (conditions.failList)
          return route.fulfill({
            status: 503,
            json: { error: { message: 'Список правил недоступен.' } },
          })
        const current = Number(url.searchParams.get('page') ?? 1)
        const offset = (current - 1) * 25
        return route.fulfill({
          json: {
            data: rules.slice(offset, offset + 25),
            meta: {
              current_page: current,
              from: offset + 1,
              to: Math.min(offset + 25, rules.length),
              last_page: Math.max(1, Math.ceil(rules.length / 25)),
              per_page: 25,
              total: rules.length,
            },
          },
        })
      }
      if (method === 'DELETE') {
        writes.push({ method, id })
        rules = rules.filter((rule) => rule.id !== id)
        return route.fulfill({ status: 204 })
      }
      const data = request.postDataJSON() as Paths
      writes.push({ method, id, data })
      if (conditions.failSave)
        return route.fulfill({
          status: 422,
          json: {
            error: {
              code: 'validation_error',
              details: { target_path: ['Укажите доступную страницу.'] },
            },
          },
        })
      const rule = { ...data, id: id ?? nextId++ }
      rules =
        id === null
          ? [rule, ...rules]
          : rules.map((item) => (item.id === id ? rule : item))
      return route.fulfill({
        status: id === null ? 201 : 200,
        json: { data: rule },
      })
    },
  )
  return { conditions, writes }
}

test('SEO navigation manages manual 301 rules and restores keyboard focus', async ({
  page,
}) => {
  const { writes } = await mockRedirects(page, [])
  await page.goto('/seo')
  await page.getByRole('tab', { name: 'Бренды' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page).toHaveURL('/seo/redirects')
  await expect(redirectTab(page)).toHaveAttribute('aria-selected', 'true')
  await expect(redirectTab(page)).toBeFocused()
  await expect(page.getByText('Ручных редиректов пока нет.')).toBeVisible()

  await addButton(page).press('Enter')
  const addEditor = page.getByRole('region', { name: 'Добавить редирект' })
  await expect(
    addEditor.getByRole('textbox', { name: 'Старый адрес' }),
  ).toBeFocused()
  await addEditor
    .getByRole('textbox', { name: 'Старый адрес' })
    .fill('/old-tiles')
  await addEditor.getByRole('textbox', { name: 'Новый адрес' }).fill('/catalog')
  await addEditor.getByRole('button', { name: 'Сохранить' }).click()
  const editEditor = page.getByRole('region', {
    name: 'Редактировать редирект',
  })
  await expect(
    editEditor.getByRole('textbox', { name: 'Новый адрес' }),
  ).toHaveValue('/catalog')
  expect(writes[0]).toEqual({
    method: 'POST',
    id: null,
    data: { source_path: '/old-tiles', target_path: '/catalog' },
  })

  const edit = page.getByRole('button', { name: 'Редактировать /old-tiles' })
  await edit.click()
  await editEditor.getByRole('textbox', { name: 'Новый адрес' }).fill('/')
  await editEditor.getByRole('button', { name: 'Сохранить' }).click()
  await expect(page.getByText('Редирект сохранён.')).toBeVisible()
  await expect(
    editEditor.getByRole('textbox', { name: 'Новый адрес' }),
  ).toHaveValue('/')
  await expect(edit).toHaveAttribute('aria-current', 'true')
  expect(writes[1]).toEqual({
    method: 'PATCH',
    id: 1,
    data: { source_path: '/old-tiles', target_path: '/' },
  })

  await editEditor.getByRole('button', { name: 'Удалить' }).click()
  const deleteDialog = page.getByRole('dialog', { name: 'Удалить редирект?' })
  await deleteDialog
    .getByRole('button', { name: 'Удалить', exact: true })
    .click()
  await expect(page.getByText('Ручных редиректов пока нет.')).toBeVisible()
  await expect(addButton(page)).toBeFocused()
  expect(writes[2]).toEqual({ method: 'DELETE', id: 1 })

  await page.getByRole('tab', { name: 'Категории' }).click()
  await expect(page).toHaveURL('/seo?type=category')
  await expect(page.getByRole('tab', { name: 'Категории' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
})

test('list retry and field errors preserve the redirect form for correction', async ({
  page,
  browserIssueGuard,
}) => {
  const { conditions } = await mockRedirects(page)
  browserIssueGuard.allowApiError(503, endpoint)
  browserIssueGuard.allowApiError(422, endpoint)
  conditions.failList = true
  await page.goto('/seo/redirects')
  await expect(page.getByRole('alert')).toHaveText('Список правил недоступен.')
  conditions.failList = false
  await page.getByRole('button', { name: 'Повторить загрузку' }).click()
  await expect(
    page.getByRole('button', { name: `Редактировать ${original.source_path}` }),
  ).toBeVisible()

  conditions.failSave = true
  await addButton(page).click()
  const editor = page.getByRole('region', { name: 'Добавить редирект' })
  const source = editor.getByRole('textbox', { name: 'Старый адрес' })
  const target = editor.getByRole('textbox', { name: 'Новый адрес' })
  await source.fill('/legacy/porcelain')
  await target.fill('/missing-page')
  await editor.getByRole('button', { name: 'Сохранить' }).click()
  await expect(editor.getByRole('alert')).toHaveText(
    'Укажите доступную страницу.',
  )
  await expect(target).toBeFocused()
  await expect(target).toHaveAttribute('aria-invalid', 'true')
  await expect(source).toHaveValue('/legacy/porcelain')
  conditions.failSave = false
  await target.fill('/category/porcelain')
  await editor.getByRole('button', { name: 'Сохранить' }).click()
  await expect(
    page
      .getByRole('region', { name: 'Редактировать редирект' })
      .getByRole('textbox', { name: 'Новый адрес' }),
  ).toHaveValue('/category/porcelain')
})

test('a paginated rule with long paths remains usable across viewport widths', async ({
  page,
}) => {
  const source = `/legacy/${'very-long-address-'.repeat(15)}tile`
  const target = '/products/long-named-tile'
  const rules = Array.from({ length: 25 }, (_, i) => ({
    id: i + 1,
    source_path: `/legacy/tile-${i + 1}`,
    target_path: target,
  }))
  await mockRedirects(page, [
    ...rules,
    { id: 26, source_path: source, target_path: target },
  ])
  await page.goto('/seo/redirects')
  const next = page
    .getByRole('navigation', { name: 'Пагинация: страница 1 из 2' })
    .getByRole('button', { name: 'Следующая страница' })
  await expect(next).toBeEnabled()
  // Scrolling can collapse the header and move the button during a mouse click.
  await next.press('Enter')
  await expect(
    page.getByRole('navigation', { name: 'Пагинация: страница 2 из 2' }),
  ).toBeVisible()
  const rule = page.getByRole('button', { name: `Редактировать ${source}` })
  await expect(rule.getByText(source, { exact: true })).toBeVisible()
  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 820 })
    await expect(rule).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width)
  }
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.setViewportSize({ width: 320, height: 720 })
  await rule.click()
  await expect(page.getByRole('textbox', { name: 'Старый адрес' })).toHaveValue(
    source,
  )
  await expect(rule).toBeHidden()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.getByRole('button', { name: 'К списку' }).click()
  await expect(rule).toBeFocused()
})

test('switching from an inline redirect with unsaved changes protects the draft', async ({
  page,
}) => {
  await mockRedirects(page)
  await page.goto('/seo/redirects')
  await page
    .getByRole('button', { name: `Редактировать ${original.source_path}` })
    .click()
  const target = page.getByRole('textbox', { name: 'Новый адрес' })
  await target.fill('/catalog')
  page.once('dialog', (confirmation) => confirmation.dismiss())
  await page.getByRole('tab', { name: 'Товары' }).click()
  await expect(page).toHaveURL('/seo/redirects')
  await expect(redirectTab(page)).toBeFocused()
  await expect(target).toHaveValue('/catalog')
})

test('catalog permissions alone do not grant access to redirect administration', async ({
  page,
}) => {
  await mockRedirects(page, [original], ['catalog.manage'])
  await page.goto('/seo/redirects')
  await expect(page).toHaveURL('/403')
  await expect(
    page.getByRole('link', { name: 'SEO', exact: true }),
  ).toHaveCount(0)
})
