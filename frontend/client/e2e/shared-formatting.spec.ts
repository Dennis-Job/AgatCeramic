import { expect, test } from '@playwright/test'

test('exact money survives SSR, hydration and client navigation at all supported widths', async ({
  page,
  request,
}, testInfo) => {
  await request.get('http://127.0.0.1:8015/__scenario?name=product-exact-money')
  const path = '/products/product-1'
  const exact = '900\u00a0719\u00a0925\u00a0474\u00a0099,93\u00a0₽'
  const html = await (await request.get(path)).text()
  expect(html).toContain(exact)
  expect(html).toContain('"price":"900719925474099.93"')
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (/hydration/i.test(message.text())) errors.push(message.text())
  })
  await page.goto(path)
  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(page.locator('.price')).toContainText(exact)
    await expect(page.locator('.amount-row output')).toHaveText(exact)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
    await page.screenshot({
      path: testInfo.outputPath(`exact-money-${width}.png`),
      fullPage: true,
    })
  }
  await page.getByRole('link', { name: 'Каталог', exact: true }).first().click()
  await expect(page).toHaveURL('/catalog')
  await page.goBack()
  await expect(page).toHaveURL(path)
  await expect(page.locator('.price')).toContainText(exact)
  expect(errors).toEqual([])
})
