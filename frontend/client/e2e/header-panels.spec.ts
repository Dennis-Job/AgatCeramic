import { expect, test } from '@playwright/test'

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
  test.describe(`header panels with ${reducedMotion} motion`, () => {
    test.use({ viewport: { width: 640, height: 900 } })

    test.beforeEach(async ({ request, page }) => {
      await request.get('http://127.0.0.1:8015/__scenario?name=submenu')
      await request.get('http://127.0.0.1:8015/__cart/reset')
      await page.emulateMedia({ reducedMotion })
    })

    test('menu and search trap focus, clear the query and restore the original trigger after switching', async ({
      page,
    }) => {
      await page.goto('/about')
      const trigger = page.getByRole('button', { name: 'Открыть меню' })
      await trigger.click()
      const menu = page.locator('#site-menu')
      await expect(menu).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(
        menu.getByRole('button', { name: 'Закрыть меню' }),
      ).toBeFocused()
      await page.keyboard.press('Shift+Tab')
      await expect(menu.getByRole('link').last()).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(
        menu.getByRole('button', { name: 'Закрыть меню' }),
      ).toBeFocused()

      await menu
        .getByRole('button', { name: 'Поиск по разделам страницы' })
        .click()
      const search = page.locator('#site-search')
      const input = search.getByRole('searchbox')
      await expect(search).toBeFocused()
      await expect(input).not.toBeFocused()
      await page.keyboard.press('Shift+Tab')
      await expect(input).toBeFocused()
      await input.fill('информация')
      const links = search.getByRole('link')
      await expect(links).toHaveCount(2)
      await links.last().focus()
      await page.keyboard.press('Tab')
      await expect(input).toBeFocused()
      await page.keyboard.press('Shift+Tab')
      await expect(links.last()).toBeFocused()
      await search.getByRole('button', { name: 'Очистить поиск' }).click()
      await expect(input).toHaveValue('')
      await expect(input).toBeFocused()
      await expect(links).toHaveCount(0)
      await page.keyboard.press('Escape')
      await expect(menu).toHaveCount(0)
      await expect(search).toHaveCount(0)
      await expect(trigger).toBeFocused()
      await expect(page.locator('body')).not.toHaveClass(/has-overlay/)

      await page.getByRole('button', { name: 'Открыть поиск' }).click()
      await expect(search).toBeFocused()
      await expect(input).toHaveValue('')
      await page.locator('.backdrop').click({ position: { x: 5, y: 400 } })
      await expect(search).toHaveCount(0)
      await expect(
        page.getByRole('button', { name: 'Открыть поиск' }),
      ).toBeFocused()
    })

    test('route changes and desktop resize close the panel and restore visible focus', async ({
      page,
    }) => {
      await page.goto('/about')
      const trigger = page.getByRole('button', { name: 'Открыть меню' })
      await trigger.click()
      const menu = page.locator('#site-menu')
      await menu
        .getByRole('button', { name: 'Информация', exact: true })
        .click()
      await menu.getByRole('link', { name: 'Контакты', exact: true }).click()
      await expect(page).toHaveURL(/\/contacts$/)
      await expect(menu).toHaveCount(0)
      await expect(trigger).toBeFocused()
      await trigger.click()
      await expect(menu).toBeFocused()
      await page.setViewportSize({ width: 1280, height: 900 })
      await expect(menu).toHaveCount(0)
      await expect(page.locator('.site-header .wordmark')).toBeFocused()
      await expect(page.locator('body')).not.toHaveClass(/has-overlay/)

      await page.getByRole('button', { name: 'Открыть поиск' }).click()
      const search = page.locator('#site-search')
      await search.getByRole('searchbox').fill('материалах')
      await search.getByRole('link', { name: /О материалах/ }).click()
      await expect(page).toHaveURL(/\/about$/)
      await expect(search).toHaveCount(0)
      await expect(
        page.getByRole('button', { name: 'Открыть поиск' }),
      ).toBeFocused()
    })

    test('a cart request waits for the menu exit before opening and returning focus', async ({
      page,
    }) => {
      await page.goto('/about')
      await page.getByRole('button', { name: 'Открыть меню' }).click()
      const menu = page.locator('#site-menu')
      await expect(menu).toBeFocused()
      // Exercise the header's event bridge while a modal panel covers its actions.
      await page.locator('.site-header__cart').dispatchEvent('click')
      const cart = page.getByRole('dialog', { name: 'Корзина', exact: true })
      if (reducedMotion === 'no-preference') {
        await expect(menu).toHaveAttribute('inert', '')
        await expect(page.locator('body')).toHaveClass(/has-overlay/)
        await expect(cart).toHaveCount(0)
      }
      await expect(menu).toHaveCount(0)
      await expect(cart).toBeFocused()
      await expect(cart.getByText('Корзина пока пуста')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(cart).toHaveCount(0)
      await expect(
        page.getByRole('button', { name: 'Корзина', exact: true }),
      ).toBeFocused()
      await expect(page.locator('body')).not.toHaveClass(/has-overlay/)
    })
  })
}
