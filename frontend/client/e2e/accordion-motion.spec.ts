import { expect, test } from '@playwright/test'

for (const route of ['/about', '/preview/about']) {
  for (const direction of ['opening', 'closing'] as const) {
    test(`accordion switches to reduced motion while ${direction} on ${route}`, async ({
      context,
      page,
      request,
    }) => {
      await request.get('http://127.0.0.1:8015/__scenario?name=accordion-page')
      await context.addCookies([
        {
          name: 'preview_test_session',
          value: 'employee',
          url: 'http://127.0.0.1:8015',
          sameSite: 'Lax',
        },
      ])
      await page.goto(route)
      await page.evaluate(() => document.fonts.ready)
      await page.evaluate(() =>
        document.documentElement.style.setProperty(
          '--motion-disclosure-duration',
          '2s',
        ),
      )
      await expect(page.locator('.accordion')).toHaveClass(
        /accordion--enhanced/,
      )
      const details = page.locator('.accordion details').first()
      const sizes = await details.evaluate((panel) => {
        const collapsed = panel.getBoundingClientRect().height
        panel.querySelector('summary')!.click()
        return { collapsed, expanded: panel.getBoundingClientRect().height }
      })
      await expect(details).toHaveAttribute('open')
      if (direction === 'opening') {
        await details.locator('summary').press('Enter')
        await expect(details).not.toHaveAttribute('open')
      }

      await page.emulateMedia({ reducedMotion: 'no-preference' })
      const intermediate = await details.evaluate(async (panel) => {
        const frame = () => new Promise(requestAnimationFrame)
        await frame()
        panel.getBoundingClientRect()
        panel.querySelector('summary')!.click()
        await frame()
        await frame()
        return panel.getBoundingClientRect().height
      })
      expect(intermediate).toBeGreaterThan(sizes.collapsed)
      expect(intermediate).toBeLessThan(sizes.expanded)

      await page.emulateMedia({ reducedMotion: 'reduce' })
      const expectedHeight =
        direction === 'opening' ? sizes.expanded : sizes.collapsed
      const snapshot = (toggle = false) =>
        details.evaluate((panel, toggle) => {
          if (toggle) panel.querySelector('summary')!.click()
          return {
            height: panel.getBoundingClientRect().height,
            visibility: getComputedStyle(panel, '::details-content')
              .contentVisibility,
          }
        }, toggle)
      expect(await snapshot()).toEqual({
        height: expectedHeight,
        visibility: direction === 'opening' ? 'visible' : 'hidden',
      })
      expect(
        await details.evaluate(
          (panel) =>
            getComputedStyle(panel, '::details-content').transitionProperty,
        ),
      ).toBe('none')

      // A new toggle must settle immediately, even before a rendering frame.
      const toggled = {
        height: direction === 'opening' ? sizes.collapsed : sizes.expanded,
        visibility: direction === 'opening' ? 'hidden' : 'visible',
      }
      expect(await snapshot(true)).toEqual(toggled)
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      expect(await snapshot()).toEqual(toggled)
    })
  }
}
