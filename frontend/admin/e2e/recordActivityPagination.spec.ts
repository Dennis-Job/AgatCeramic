import { mockAdminBaseline } from './adminBaselineApi'
import { createDeferredApiRequests } from './deferredApi'
import { expect, test, type Page } from './fixtures'

const timestamp = '2026-10-22T07:42:00Z'
const workspaces = [
  {
    name: 'order',
    workspace: '/orders?order=1',
    endpoint: '/api/v1/admin/orders/1',
    permission: 'orders.view',
    record: {
      id: 1,
      order_number: 'AC-20261022-PAGINATION',
      customer: { name: 'Иван Петров', phone: null, email: null },
      items: [],
      total_amount: '0.00',
      payment_status: 'not_paid',
      status: 'new',
      created_at: timestamp,
    },
  },
  {
    name: 'contact',
    workspace: '/contacts?contact=1',
    endpoint: '/api/v1/admin/contact-requests/1',
    permission: 'contacts.view',
    record: {
      id: 1,
      type: 'callback',
      contact: { name: 'Иван Петров', phone: null, email: null },
      status: 'new',
      created_at: timestamp,
    },
  },
]

async function mockActivity(
  page: Page,
  workspace: (typeof workspaces)[number],
  readOnly = false,
) {
  await mockAdminBaseline(page)
  if (readOnly)
    await page.route('**/api/v1/admin/auth/me', (route) =>
      route.fulfill({
        json: {
          data: {
            id: 1,
            name: 'Сотрудник',
            permissions: [workspace.permission],
          },
        },
      }),
    )
  const history = Array.from({ length: 101 }, (_, index) => ({
    id: index + 1,
    from_status: 'new',
    to_status: 'processing',
    actor: { id: 1, name: `Сотрудник №${index + 1}` },
    occurred_at: timestamp,
  }))
  const comments = Array.from({ length: 125 }, (_, index) => ({
    id: index + 1,
    body: `Комментарий №${index + 1}`,
    author: null,
    created_at: timestamp,
  }))
  const deferred = createDeferredApiRequests()
  let failHistoryPage = false
  let concurrentPost = false
  let failRefresh = false
  let posted = false
  await page.route(
    (url) => url.pathname === workspace.endpoint,
    (route) => route.fulfill({ json: { data: workspace.record } }),
  )
  await page.route(
    (url) =>
      [
        `${workspace.endpoint}/status-history`,
        `${workspace.endpoint}/comments`,
      ].includes(url.pathname),
    async (route) => {
      const { pathname, searchParams } = new URL(route.request().url())
      if (route.request().method() === 'POST') {
        posted = true
        const entry = {
          id: comments.length + 1,
          body: route.request().postDataJSON().body,
          author: null,
          created_at: timestamp,
        }
        comments.push(entry)
        if (concurrentPost)
          comments.push({
            ...entry,
            id: entry.id + 1,
            body: 'Комментарий другого сотрудника',
          })
        return route.fulfill({ status: 201, json: { data: entry } })
      }

      const isHistory = pathname.endsWith('/status-history')
      const current = Number(searchParams.get('page') ?? 1)
      const perPage = Number(searchParams.get('per_page') ?? 25)
      if (!isHistory && posted && failRefresh) {
        failRefresh = false
        return route.fulfill({
          status: 503,
          json: { error: { message: 'Комментарии временно недоступны.' } },
        })
      }
      if (isHistory && current === 2) {
        await deferred.wait('history page 2')
        if (failHistoryPage) {
          failHistoryPage = false
          return route.fulfill({
            status: 503,
            json: { error: { message: 'История временно недоступна.' } },
          })
        }
      }

      const rows = isHistory ? history : comments
      return route.fulfill({
        json: {
          data: rows.slice((current - 1) * perPage, current * perPage),
          meta: {
            current_page: current,
            last_page: Math.max(1, Math.ceil(rows.length / perPage)),
            per_page: perPage,
            total: rows.length,
          },
        },
      })
    },
  )
  return {
    prepareCommentSave(
      existing: number,
      concurrent: boolean,
      failFirstRead: boolean,
    ) {
      comments.splice(existing)
      concurrentPost = concurrent
      failRefresh = failFirstRead
    },
    delayAndFailHistoryPage() {
      failHistoryPage = true
      return deferred.defer('history page 2')
    },
  }
}

for (const workspace of workspaces) {
  test(`${workspace.name} pages past 100 entries and opens the new comment on a new last page`, async ({
    page,
  }) => {
    await mockActivity(page, workspace)
    await page.goto(workspace.workspace)
    const drawer = page.getByRole('dialog')
    const historyNav = drawer.getByRole('navigation', {
      name: 'Страницы истории статусов',
    })
    const commentsNav = drawer.getByRole('navigation', {
      name: 'Страницы внутренних комментариев',
    })
    await expect(historyNav).toContainText('1–25 из 101')
    await expect(commentsNav).toContainText('1–25 из 125')
    await expect(
      historyNav.getByRole('button', { name: 'Предыдущая страница' }),
    ).toBeDisabled()

    for (let start = 26; start <= 101; start += 25) {
      await historyNav
        .getByRole('button', { name: 'Следующая страница' })
        .click()
      await expect(
        drawer.getByText(`Сотрудник №${start} ·`, { exact: false }),
      ).toBeVisible()
    }
    await expect(historyNav).toContainText('101–101 из 101')
    await expect(
      historyNav.getByRole('button', { name: 'Следующая страница' }),
    ).toBeDisabled()
    await expect(commentsNav).toContainText('1–25 из 125')

    for (let start = 26; start <= 101; start += 25) {
      await commentsNav
        .getByRole('button', { name: 'Следующая страница' })
        .click()
      await expect(
        drawer.getByText(`Комментарий №${start}`, { exact: true }),
      ).toBeVisible()
    }
    await expect(
      drawer.getByText('Комментарий №125', { exact: true }),
    ).toBeVisible()
    await commentsNav
      .getByRole('button', { name: 'Предыдущая страница' })
      .click()
    await expect(commentsNav).toContainText('76–100 из 125')

    const draft = drawer.getByLabel('Новый внутренний комментарий')
    await draft.fill('Уточнили время доставки')
    await drawer.getByRole('button', { name: 'Добавить', exact: true }).click()
    await expect(
      drawer.getByText('Уточнили время доставки', { exact: true }),
    ).toBeVisible()
    await expect(commentsNav).toContainText('126–126 из 126')
    await expect(historyNav).toContainText('101–101 из 101')
    await expect(draft).toHaveValue('')
  })

  test(`${workspace.name} viewer can retry a page independently without write access`, async ({
    page,
    browserIssueGuard,
  }) => {
    const activity = await mockActivity(page, workspace, true)
    const failedPage = activity.delayAndFailHistoryPage()
    browserIssueGuard.allowApiError(503, `${workspace.endpoint}/status-history`)
    try {
      await page.goto(workspace.workspace)
      const drawer = page.getByRole('dialog')
      const historyNav = drawer.getByRole('navigation', {
        name: 'Страницы истории статусов',
      })
      const commentsNav = drawer.getByRole('navigation', {
        name: 'Страницы внутренних комментариев',
      })
      const next = historyNav.getByRole('button', {
        name: 'Следующая страница',
      })
      await next.focus()
      await next.press('Enter')
      await failedPage.requested
      await expect(next).toBeDisabled()
      await expect(
        drawer.getByRole('heading', { name: 'История статусов' }),
      ).toBeFocused()
      await expect(
        drawer.getByText('Сотрудник №1 ·', { exact: false }),
      ).toBeVisible()
      await commentsNav
        .getByRole('button', { name: 'Следующая страница' })
        .click()
      await expect(commentsNav).toContainText('26–50 из 125')
      failedPage.release()
      await expect(drawer.getByRole('alert')).toHaveText(
        'История временно недоступна.',
      )
      await expect(
        commentsNav.getByRole('button', { name: 'Следующая страница' }),
      ).toBeFocused()
      const retry = drawer.getByRole('button', {
        name: 'Повторить загрузку страницы',
      })
      await retry.focus()
      await retry.press('Enter')
      await expect(historyNav).toContainText('26–50 из 101')
      await expect(
        historyNav.getByRole('button', { name: 'Предыдущая страница' }),
      ).toBeFocused()
      await expect(commentsNav).toContainText('26–50 из 125')
      await expect(
        drawer.getByLabel('Новый внутренний комментарий'),
      ).toHaveCount(0)
    } finally {
      failedPage.release()
    }
  })

  for (const failFirstRead of [false, true]) {
    test(`${workspace.name} finds the saved comment when a concurrent write opens another page (read failure: ${failFirstRead})`, async ({
      page,
      browserIssueGuard,
    }) => {
      const activity = await mockActivity(page, workspace)
      activity.prepareCommentSave(124, true, failFirstRead)
      if (failFirstRead)
        browserIssueGuard.allowApiError(503, `${workspace.endpoint}/comments`)
      await page.goto(workspace.workspace)
      const drawer = page.getByRole('dialog')
      const navigation = drawer.getByRole('navigation', {
        name: 'Страницы внутренних комментариев',
      })
      await expect(navigation).toContainText('1–25 из 124')
      const draft = drawer.getByLabel('Новый внутренний комментарий')
      await draft.fill('Согласовано время доставки')
      await drawer
        .getByRole('button', { name: 'Добавить', exact: true })
        .click()
      await expect(draft).toHaveValue('')

      const saved = drawer.getByText('Согласовано время доставки', {
        exact: true,
      })
      const confirmation = drawer.getByRole('status').filter({
        hasText: 'Комментарий сохранён',
      })
      if (failFirstRead) {
        await expect(drawer.getByRole('alert')).toHaveText(
          'Комментарии временно недоступны.',
        )
        await expect(confirmation).toBeAttached()
        await expect(saved).toBeVisible()
        await drawer
          .getByRole('button', { name: 'Повторить загрузку страницы' })
          .click()
      }
      await expect(navigation).toContainText('101–125 из 126')
      await expect(saved).toBeVisible()
      await expect(confirmation).toHaveCount(0)
      await navigation
        .getByRole('button', { name: 'Следующая страница' })
        .click()
      await expect(
        drawer.getByText('Комментарий другого сотрудника', { exact: true }),
      ).toBeVisible()
      await expect(saved).toHaveCount(0)
    })
  }

  test(`${workspace.name} shows the first saved comment when refreshing the empty list fails`, async ({
    page,
    browserIssueGuard,
  }, testInfo) => {
    const activity = await mockActivity(page, workspace)
    activity.prepareCommentSave(0, false, true)
    browserIssueGuard.allowApiError(503, `${workspace.endpoint}/comments`)
    await page.setViewportSize({ width: 320, height: 900 })
    await page.goto(workspace.workspace)
    const drawer = page.getByRole('dialog')
    const empty = drawer.getByText('Комментариев пока нет.', { exact: true })
    await expect(empty).toBeVisible()
    await drawer
      .getByLabel('Новый внутренний комментарий')
      .fill('Первый комментарий по доставке')
    await drawer.getByRole('button', { name: 'Добавить', exact: true }).click()
    await expect(drawer.getByRole('alert')).toHaveText(
      'Комментарии временно недоступны.',
    )
    await expect(empty).toHaveCount(0)
    await expect(
      drawer.getByText('Первый комментарий по доставке', { exact: true }),
    ).toBeInViewport()
    await page.screenshot({
      path: testInfo.outputPath('saved-comment-refresh-error-320.png'),
    })
  })
}
