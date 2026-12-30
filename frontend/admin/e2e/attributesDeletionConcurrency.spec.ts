import { expect, test } from './fixtures'
import { mockAttributesWorkspace } from './attributesWorkspaceApi'
import { createDeferredApiRequests } from './deferredApi'

for (const width of [320, 1280]) {
  for (const target of ['attribute', 'group'] as const) {
    test(`${target} deletion cannot overlap initial or post-save loading at ${width}px`, async ({
      page,
    }) => {
      const deferred = createDeferredApiRequests()
      const api = await mockAttributesWorkspace(page, { deferred })
      const reads: string[] = []
      page.on('request', (request) => {
        const path = new URL(request.url()).pathname
        if (
          request.method() === 'GET' &&
          /\/admin\/(attributes|attribute-groups)$/.test(path)
        )
          reads.push(request.url())
      })
      await page.setViewportSize({ width, height: 1000 })
      const initial = deferred.defer('GET /admin/attributes')
      await page.goto('/attributes?group=1')
      await initial.requested
      const add = page.getByRole('button', {
        name: 'Добавить характеристику',
        exact: true,
      })
      const removeButtons = page.getByRole('button', { name: /^Удалить/ })
      await expect(page.getByText('Загрузка характеристик…')).toBeVisible()
      await expect(add).toBeDisabled()
      await expect(removeButtons).toHaveCount(0)
      initial.release()
      const row = page.getByRole('article', {
        name: 'Характеристика Ширина',
        exact: true,
      })
      await expect(row).toBeVisible()
      await expect(add).toBeEnabled()
      const readCount = reads.length
      const remove =
        target === 'attribute'
          ? row.getByRole('button', { name: /^Удалить/ })
          : page.getByRole('button', {
              name: 'Удалить группу Размеры',
              exact: true,
            })
      const deletion = page.getByRole('dialog', {
        name:
          target === 'attribute'
            ? 'Удалить характеристику?'
            : 'Удалить группу?',
        exact: true,
      })
      await remove.click()
      await expect(deletion).toBeVisible()
      // Keyboard stays inside the open confirmation; no reload action exists.
      for (let index = 0; index < 3; index++) {
        await page.keyboard.press('Tab')
        expect(
          await deletion.evaluate((element) =>
            element.contains(document.activeElement),
          ),
        ).toBe(true)
      }
      await page.keyboard.press('Escape')
      await expect(deletion).toHaveCount(0)
      await expect(remove).toBeFocused()
      expect(reads).toHaveLength(readCount)

      await row.getByRole('button', { name: /^Редактировать/ }).click()
      const editor = page.getByRole('dialog', {
        name: 'Характеристика: Ширина',
        exact: true,
      })
      const patch = deferred.defer('PATCH /admin/attributes/1')
      const refresh = deferred.defer('GET /admin/attributes')
      await editor
        .getByRole('button', { name: 'Сохранить', exact: true })
        .click()
      await patch.requested
      await page.keyboard.press('Escape')
      await expect(editor).toBeVisible()
      await expect(
        editor.getByRole('button', { name: 'Закрыть окно характеристики' }),
      ).toBeDisabled()
      expect(reads).toHaveLength(readCount)
      patch.release()
      await refresh.requested
      await expect(editor).toHaveCount(0)
      await expect(page.getByText('Загрузка характеристик…')).toBeVisible()
      await expect(removeButtons).toHaveCount(0)
      await expect(add).toBeDisabled()
      refresh.release()
      await expect(row).toBeVisible()
      await expect(add).toBeEnabled()

      const beforeDeleteReads = reads.length
      const pendingDelete = deferred.defer(
        `DELETE /admin/${target === 'attribute' ? 'attributes' : 'attribute-groups'}/1`,
      )
      await remove.click()
      await deletion
        .getByRole('button', { name: 'Удалить', exact: true })
        .click()
      await pendingDelete.requested
      await page.keyboard.press('Escape')
      await expect(deletion).toBeVisible()
      await expect(
        deletion.getByRole('button', { name: 'Отмена', exact: true }),
      ).toBeDisabled()
      await expect(
        deletion.getByRole('button', { name: 'Удаление…', exact: true }),
      ).toBeDisabled()
      expect(reads).toHaveLength(beforeDeleteReads)
      pendingDelete.release()
      await expect(deletion).toHaveCount(0)
      if (target === 'attribute') {
        await expect(row).toHaveCount(0)
        expect(api.attributes.some((item) => item.id === 1)).toBe(false)
      } else {
        await expect(page).toHaveURL(/group=ungrouped/)
        await expect(row).toBeVisible()
        await expect(
          page.getByRole('heading', { name: 'Без группы', exact: true }),
        ).toBeVisible()
        expect(api.groups.some((item) => item.id === 1)).toBe(false)
        expect(
          api.attributes.filter((item) => item.attribute_group_id === 1),
        ).toEqual([])
      }
      expect(reads).toHaveLength(beforeDeleteReads)
      await page.reload()
      await expect(add).toBeEnabled()
      if (target === 'attribute') await expect(row).toHaveCount(0)
      else {
        await expect(row).toBeVisible()
        await expect(
          page.getByRole('heading', { name: 'Без группы', exact: true }),
        ).toBeVisible()
      }
    })
  }
}

test('saving a group updates the selection without starting a collection reload', async ({
  page,
}) => {
  await mockAttributesWorkspace(page)
  await page.goto('/attributes?group=1')
  await page
    .getByRole('button', { name: 'Редактировать группу Размеры', exact: true })
    .click()
  const reads: string[] = []
  page.on('request', (request) => {
    if (
      request.method() === 'GET' &&
      /\/admin\/(attributes|attribute-groups)$/.test(
        new URL(request.url()).pathname,
      )
    )
      reads.push(request.url())
  })
  const editor = page.getByRole('dialog', { name: 'Группа: Размеры' })
  await expect(
    editor.getByRole('heading', { name: 'Группа: Размеры', exact: true }),
  ).toBeVisible()
  await editor
    .getByRole('textbox', { name: /^Название(?:\s|$)/ })
    .fill('Размеры плитки')
  await editor.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await expect(editor).toHaveCount(0)
  await expect(
    page.getByRole('heading', { name: 'Размеры плитки', exact: true }),
  ).toBeVisible()
  await expect(page).toHaveURL(/group=1/)
  expect(reads).toEqual([])
})
