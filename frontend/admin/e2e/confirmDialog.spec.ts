import AxeBuilder from './approvedAccessibility'
import { expect, test, type Page } from './fixtures'
import { mockAdminBaseline } from './adminBaselineApi'

const roleName = 'Длинное название роли для сотрудников магазина '
  .repeat(12)
  .trim()

async function openConfirmation(page: Page, name = roleName) {
  await mockAdminBaseline(page, false, 'default', undefined, {
    '/admin/roles': {
      data: [
        {
          id: 7,
          name,
          slug: 'confirmation-fixture',
          is_system: false,
          users_count: 0,
          permissions: [],
        },
      ],
    },
  })
  await page.goto('/roles')
  const opener = page.getByRole('button', {
    name: `Удалить роль ${name}`,
    exact: true,
  })
  await opener.click()
  return {
    opener,
    dialog: page.getByRole('dialog', { name: 'Удалить роль?', exact: true }),
  }
}

for (const width of [320, 640, 768, 1024, 1280]) {
  test(`long confirmation keeps its actions and keyboard access at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 400 })
    const { opener, dialog } = await openConfirmation(page)
    const description = dialog.locator('#confirm-dialog-description')
    const cancel = dialog.getByRole('button', { name: 'Отмена', exact: true })
    const confirm = dialog.getByRole('button', { name: 'Удалить', exact: true })
    await expect(cancel).toBeInViewport({ ratio: 1 })
    await expect(confirm).toBeInViewport({ ratio: 1 })
    await expect(cancel).toBeFocused()
    await expect(description).toHaveAttribute('tabindex', '0')
    await cancel.press('Shift+Tab')
    await expect(description).toBeFocused()
    await description.press('End')
    await expect
      .poll(() => description.evaluate((node) => node.scrollTop))
      .toBeGreaterThan(0)
    await description.press('Tab')
    await expect(cancel).toBeFocused()
    await cancel.press('Tab')
    await expect(confirm).toBeFocused()
    await confirm.press('Tab')
    await expect(description).toBeFocused()
    await description.press('Shift+Tab')
    await expect(confirm).toBeFocused()
    await dialog.screenshot({
      path: testInfo.outputPath(`confirm-long-${width}.png`),
    })
    expect(
      (await new AxeBuilder({ page }).include('[role="dialog"]').analyze())
        .violations,
    ).toEqual([])
    if (width === 320) {
      await page.setViewportSize({ width, height: 1600 })
      await expect(description).toHaveAttribute('tabindex', '-1')
      await page.setViewportSize({ width, height: 400 })
      await expect(description).toHaveAttribute('tabindex', '0')
    }
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(opener).toBeFocused()
  })
}

test('a short confirmation retains the two-action keyboard cycle', async ({
  page,
}) => {
  const { opener, dialog } = await openConfirmation(page, 'Короткая роль')
  const description = dialog.locator('#confirm-dialog-description')
  const cancel = dialog.getByRole('button', { name: 'Отмена', exact: true })
  const confirm = dialog.getByRole('button', { name: 'Удалить', exact: true })
  await expect(description).toHaveAttribute('tabindex', '-1')
  await expect(cancel).toBeFocused()
  await cancel.press('Tab')
  await expect(confirm).toBeFocused()
  await confirm.press('Tab')
  await expect(cancel).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(opener).toBeFocused()
})

test('confirmation keeps busy actions locked and recovers after an error', async ({
  page,
  browserIssueGuard,
}) => {
  await page.setViewportSize({ width: 320, height: 400 })
  const { opener, dialog } = await openConfirmation(page)
  const requested = Promise.withResolvers<void>()
  const released = Promise.withResolvers<void>()
  browserIssueGuard.allowApiError(500, '/api/v1/admin/roles/7')
  await page.route('**/api/v1/admin/roles/7', async (route) => {
    requested.resolve()
    await released.promise
    await route.fulfill({
      status: 500,
      json: {
        error: { code: 'server_error', message: 'Не удалось удалить роль.' },
      },
    })
  })
  const cancel = dialog.getByRole('button', { name: 'Отмена', exact: true })
  const confirm = dialog.getByRole('button', { name: 'Удалить', exact: true })
  await confirm.click()
  await requested.promise
  await expect(cancel).toBeDisabled()
  await expect(dialog.getByRole('button', { name: 'Удаление…' })).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeVisible()
  await page.mouse.click(0, 0)
  await expect(dialog).toBeVisible()
  released.resolve()
  await expect(confirm).toBeEnabled()
  await expect(cancel).toBeEnabled()
  await expect(dialog.getByRole('alert')).toContainText(
    'Не удалось удалить роль.',
  )
  await cancel.click()
  await expect(dialog).toBeHidden()
  await expect(opener).toBeFocused()
})
