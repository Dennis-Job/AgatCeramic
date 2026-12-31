import AxeBuilder from './approvedAccessibility'
import { expect, test } from './fixtures'

const timestamp = '2026-09-26T10:00:00Z'
const pixel =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg=='
const photo = {
  id: 77,
  kind: 'image',
  url: pixel,
  thumbnail_url: pixel,
  title: 'Фото входа',
  alt: 'Вход в магазин',
}
const maps = {
  yandex:
    'https://api-maps.yandex.ru/frame/v1/-/Example?lang=ru_RU&scroll=true',
  two_gis: 'https://platform.2gis.ru/api/map-constructor/widget?data=example',
  google: 'https://www.google.com/maps/embed?pb=!1m1!2m1',
}

type WorkingHour = {
  weekday: number
  is_closed: boolean
  opens_at: string | null
  closes_at: string | null
}

test('editor saves a store with photo and map embeds, sets its hours, publishes and deletes it', async ({
  page,
}, testInfo) => {
  let store: {
    id: number
    name: string
    address: string
    phone: string | null
    is_published: boolean
    working_hours: WorkingHour[]
    created_at: string
    updated_at: string
  } | null = null
  let submittedHours: WorkingHour[] = []

  await page.route('**/sanctum/csrf-cookie', (route) =>
    route.fulfill({ status: 204 }),
  )
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '')
    const method = route.request().method()
    if (path === '/admin/auth/me')
      return route.fulfill({
        json: {
          data: {
            id: 1,
            name: 'Редактор',
            email: 'editor@example.test',
            status: 'active',
            permissions: ['content.manage', 'media.manage'],
          },
        },
      })
    if (path === '/admin/media' && method === 'POST')
      return route.fulfill({ status: 201, json: { data: photo } })
    if (path === '/admin/media/77' && method === 'GET')
      return route.fulfill({ json: { data: photo } })
    if (path === '/admin/pages' && method === 'GET')
      return route.fulfill({
        json: {
          data: [],
          meta: { current_page: 1, last_page: 1, per_page: 25, total: 0 },
        },
      })
    if (path === '/admin/stores' && method === 'GET')
      return route.fulfill({
        json: {
          data: store ? [store] : [],
          meta: {
            current_page: 1,
            last_page: 1,
            per_page: 25,
            total: store ? 1 : 0,
          },
        },
      })
    if (path === '/admin/stores' && method === 'POST') {
      const payload = route.request().postDataJSON()
      store = {
        id: 7,
        ...payload,
        working_hours: Array.from({ length: 7 }, (_, index) => ({
          weekday: index + 1,
          is_closed: true,
          opens_at: null,
          closes_at: null,
        })),
        created_at: timestamp,
        updated_at: timestamp,
      }
      return route.fulfill({ status: 201, json: { data: store } })
    }
    if (path === '/admin/stores/7/working-hours' && method === 'PUT') {
      submittedHours = route.request().postDataJSON().working_hours
      store = { ...store!, working_hours: submittedHours }
      return route.fulfill({ json: { data: store } })
    }
    if (path === '/admin/stores/7' && method === 'PATCH') {
      store = { ...store!, ...route.request().postDataJSON() }
      return route.fulfill({ json: { data: store } })
    }
    if (path === '/admin/stores/7' && method === 'DELETE') {
      store = null
      return route.fulfill({ status: 204 })
    }
    return route.fulfill({
      status: 404,
      json: { error: { message: 'Unknown endpoint' } },
    })
  })

  await page.goto('/content')
  await page.getByRole('button', { name: 'Магазины' }).click()
  await expect(page.getByText('Магазинов пока нет.')).toBeVisible()
  await page.getByRole('button', { name: 'Добавить магазин' }).click()
  const storeName = `Тёплый дом — ${'керамическая плитка '.repeat(12)}`.trim()
  await page.getByLabel('Название').fill(storeName)
  await page.getByLabel('Адрес').fill('Москва, ул. Ленина, 1')
  const phone = page.getByRole('textbox', { name: /^Телефон/ })
  await expect(phone).toHaveValue('+7')
  await phone.fill('8 (495) 120-45-67')
  await expect(phone).toHaveValue('+7 (495) 120-45-67')
  const editor = page.getByRole('dialog', { name: 'Новый магазин' })
  const save = editor.getByRole('button', { name: 'Сохранить', exact: true })
  const cancel = editor.getByRole('button', { name: 'Отмена', exact: true })
  await editor.getByLabel('Загрузить файл — Фото магазина').setInputFiles({
    name: 'store.png',
    mimeType: 'image/png',
    buffer: Buffer.from(pixel.split(',')[1]!, 'base64'),
  })
  await expect(save).toBeDisabled()
  await editor.getByLabel('Описание загружаемого изображения').fill(photo.alt)
  await editor.getByRole('button', { name: 'Загрузить и выбрать' }).click()
  const preview = editor.getByRole('button', {
    name: 'Увеличить фото магазина',
  })
  await preview.click()
  const viewer = page.getByRole('dialog', { name: 'Просмотр изображения' })
  await expect(viewer).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(viewer).toBeHidden()
  await expect(preview).toBeFocused()
  await editor
    .getByLabel('Яндекс Карты')
    .fill(
      `<iframe src="${maps.yandex.replace('&', '&amp;')}" width="600"></iframe>`,
    )
  await editor.getByLabel('2ГИС').fill(maps.two_gis)
  await editor.getByLabel('Google Maps').fill(maps.google)
  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    expect(
      await editor.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true)
    expect((await editor.boundingBox())!.width).toBe(Math.min(768, width - 32))
    await expect(save).toBeInViewport({ ratio: 1 })
    await expect(cancel).toBeInViewport({ ratio: 1 })
  }
  await editor.screenshot({ path: testInfo.outputPath('store-editor.png') })
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.setViewportSize({ width: 320, height: 400 })
  const close = editor.getByRole('button', { name: 'Закрыть окно магазина' })
  const closeTop = (await close.boundingBox())!.y
  const saveTop = (await save.boundingBox())!.y
  const publish = editor.getByText('Опубликовать магазин', { exact: true })
  await publish.scrollIntoViewIfNeeded()
  await expect(close).toBeInViewport({ ratio: 1 })
  await expect(save).toBeInViewport({ ratio: 1 })
  await expect(cancel).toBeInViewport({ ratio: 1 })
  expect((await close.boundingBox())!.y).toBe(closeTop)
  expect((await save.boundingBox())!.y).toBe(saveTop)
  expect((await publish.boundingBox())!.y).toBeLessThan(
    (await editor.locator('footer').boundingBox())!.y,
  )
  expect((await cancel.boundingBox())!.y).toBe(saveTop)
  await editor.screenshot({ path: testInfo.outputPath('store-editor-320.png') })
  const createRequest = page.waitForRequest(
    (request) =>
      request.method() === 'POST' && request.url().endsWith('/admin/stores'),
  )
  await save.click()
  expect((await createRequest).postDataJSON()).toMatchObject({
    phone: '+74951204567',
    image_media_id: photo.id,
    map_embeds: maps,
  })
  await expect(page.getByText(storeName, { exact: true })).toBeVisible()
  await expect(
    page.getByText('+7 (495) 120-45-67', { exact: true }),
  ).toBeVisible()
  await expect(page.getByText('Черновик')).toBeVisible()
  const closeNotice = page.getByRole('button', {
    name: 'Закрыть уведомление',
  })
  await closeNotice.click()
  await page.getByRole('heading', { name: 'Список магазинов' }).hover()
  await expect(closeNotice).toBeHidden()
  for (const width of [320, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width)
  }

  await page
    .getByRole('button', { name: `Часы работы магазина ${storeName}` })
    .click()
  const schedule = page.getByRole('dialog', { name: 'Часы работы' })
  await expect(schedule).toHaveAccessibleDescription(storeName)
  const scheduleClose = schedule.getByRole('button', {
    name: 'Закрыть часы работы',
  })
  const scheduleSave = schedule.getByRole('button', {
    name: 'Сохранить часы работы',
  })
  const scheduleCancel = schedule.getByRole('button', { name: 'Отмена' })
  const dayOff = schedule.getByRole('checkbox', {
    name: 'Понедельник — выходной',
  })
  await dayOff.press('Space')
  const opening = schedule.getByRole('textbox', {
    name: 'Понедельник — открытие',
    exact: true,
  })
  const closing = schedule.getByRole('textbox', {
    name: 'Понедельник — закрытие',
    exact: true,
  })
  const timeTrigger = schedule.getByRole('button', {
    name: 'Выбрать время: Понедельник — открытие',
  })
  const timePanel = schedule.getByRole('region', {
    name: 'Выбор времени: Понедельник — открытие',
  })
  const hour = timePanel.getByRole('group', { name: 'Часы' })
  const minute = timePanel.getByRole('group', { name: 'Минуты' })
  await closing.fill('25:00')
  expect(
    await closing.evaluate(
      (input: HTMLInputElement) => input.validity.patternMismatch,
    ),
  ).toBe(true)
  await closing.fill('1843')
  await closing.press('Tab')
  await expect(closing).toHaveValue('18:43')
  for (const [width, height] of [
    [320, 400],
    [640, 800],
    [768, 800],
    [1024, 800],
    [1224, 900],
    [1280, 800],
  ] as const) {
    await page.setViewportSize({ width, height })
    expect((await schedule.boundingBox())!.width).toBe(
      Math.min(672, width - 32),
    )
    expect(
      await schedule.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true)
    await expect(scheduleSave).toBeInViewport({ ratio: 1 })
    const [dayOffBox, openingBox, closingBox] = await Promise.all(
      [dayOff, opening, closing].map((control) =>
        control.locator('..').boundingBox(),
      ),
    )
    if (width >= 640) {
      const { y, height } = dayOffBox!
      expect(openingBox).toMatchObject({ y, height })
      expect(closingBox).toMatchObject({ y, height })
    } else {
      expect(openingBox!.y).toBeGreaterThan(dayOffBox!.y + dayOffBox!.height)
      expect(closingBox!.y).toBeGreaterThan(openingBox!.y + openingBox!.height)
    }
    await timeTrigger.click()
    await expect(timePanel).toBeInViewport({ ratio: 1 })
    await expect(
      hour.getByRole('radio', { name: '09', exact: true }),
    ).toBeInViewport({ ratio: 1 })
    await expect(
      hour.getByRole('radio', { name: '09', exact: true }),
    ).toBeChecked()
    await expect(
      minute.getByRole('radio', { name: '00', exact: true }),
    ).toBeChecked()
    if (width === 320 || width === 1280)
      await page.screenshot({
        path: testInfo.outputPath(`store-time-panel-${width}.png`),
      })
    await timeTrigger.press('Escape')
    await expect(timePanel).toBeHidden()
    await expect(schedule).toBeVisible()
    await expect(timeTrigger).toBeFocused()
  }
  await timeTrigger.press('Enter')
  await expect(timePanel).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(
    hour.getByRole('radio', { name: '09', exact: true }),
  ).toBeFocused()
  await page.keyboard.press('ArrowDown')
  const ten = hour.getByRole('radio', { name: '10', exact: true })
  await expect(ten).toBeChecked()
  await ten.press('Escape')
  await expect(timePanel).toBeHidden()
  await expect(timeTrigger).toBeFocused()
  await timeTrigger.click()
  await schedule.getByRole('heading', { name: 'Часы работы' }).click()
  await expect(timePanel).toBeHidden()
  await expect(opening).toHaveValue('09:00')
  await timeTrigger.click()
  await hour.getByRole('radio', { name: '10', exact: true }).check()
  await minute.getByRole('radio', { name: '17', exact: true }).check()
  await timePanel.evaluate(async (panel) => {
    // Measure contrast after the selected colors finish transitioning.
    await Promise.all(
      panel
        .getAnimations({ subtree: true })
        .map((animation) => animation.finished),
    )
  })
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await timePanel.getByRole('button', { name: 'Применить' }).click()
  await expect(timePanel).toBeHidden()
  await expect(opening).toHaveValue('10:17')
  await schedule.screenshot({ path: testInfo.outputPath('store-hours.png') })
  await page.setViewportSize({ width: 320, height: 400 })
  const scheduleCloseTop = (await scheduleClose.boundingBox())!.y
  const scheduleSaveTop = (await scheduleSave.boundingBox())!.y
  const sunday = schedule.locator('label').filter({
    has: page.getByRole('checkbox', { name: 'Воскресенье — выходной' }),
  })
  await sunday.scrollIntoViewIfNeeded()
  await expect(sunday).toBeInViewport({ ratio: 1 })
  await expect(scheduleClose).toBeInViewport({ ratio: 1 })
  await expect(scheduleSave).toBeInViewport({ ratio: 1 })
  await expect(scheduleCancel).toBeInViewport({ ratio: 1 })
  expect((await scheduleClose.boundingBox())!.y).toBe(scheduleCloseTop)
  expect((await scheduleSave.boundingBox())!.y).toBe(scheduleSaveTop)
  expect((await scheduleCancel.boundingBox())!.y).toBe(scheduleSaveTop)
  await schedule.screenshot({
    path: testInfo.outputPath('store-hours-320.png'),
  })
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await scheduleSave.click()
  await expect(page.getByText('Часы работы сохранены.')).toBeVisible()
  expect(submittedHours).toHaveLength(7)
  expect(submittedHours[0]).toEqual({
    weekday: 1,
    is_closed: false,
    opens_at: '10:17',
    closes_at: '18:43',
  })

  await page
    .getByRole('button', { name: `Редактировать магазин ${storeName}` })
    .click()
  await expect(page.getByLabel('Яндекс Карты')).toHaveValue(maps.yandex)
  await expect(page.getByLabel('2ГИС')).toHaveValue(maps.two_gis)
  await expect(page.getByLabel('Google Maps')).toHaveValue(maps.google)
  await page.getByText('Опубликовать магазин', { exact: true }).click()
  await page.getByRole('button', { name: 'Сохранить' }).click()
  await expect(page.getByText('Опубликован')).toBeVisible()
  await page
    .getByRole('button', { name: `Удалить магазин ${storeName}` })
    .click()
  await page
    .getByRole('dialog', { name: 'Удалить магазин?' })
    .getByRole('button', { name: 'Удалить' })
    .click()
  await expect(page.getByText('Магазинов пока нет.')).toBeVisible()
})
