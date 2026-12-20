import { expect, test, type Page } from '@playwright/test'
import { createMeetingType, unique, type Slots } from './support/api'

// Бронирование on meeting types each test creates through the API. The backend runs on real time and the
// database lives for the whole run; meetings take time from every type, so every test books a day of its
// own a few working days ahead, away from the first days that the other specs read, and uses a unique guest
// name.

const OWNER_TIME_ZONE = 'Europe/Moscow'

const openMeetingTypePage = async (page: Page, id: string): Promise<string[]> => {
  const slotsResponse = page.waitForResponse(
    (response) => new URL(response.url()).pathname === `/api/meeting-types/${id}/slots`,
  )
  await page.goto(`/book/${id}`)
  return ((await (await slotsResponse).json()) as Slots).slots
}

const time = (moment: string) =>
  new Intl.DateTimeFormat('ru', {
    timeZone: OWNER_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
  }).format(Date.parse(moment))

const dayKey = (moment: string) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: OWNER_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(Date.parse(moment))

const calendarDayName = (key: string) =>
  new Intl.DateTimeFormat('ru', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${key}T12:00:00Z`))

/** The slots of the n-th day (from 0) that has free slots. */
const slotsOfDay = (slots: string[], index: number): string[] => {
  const days = [...new Set(slots.map(dayKey))]
  const day = days[index]
  if (!day) throw new Error(`No day number ${index} with free slots`)
  return slots.filter((slot) => dayKey(slot) === day)
}

const freeTimes = (page: Page) =>
  page.getByRole('list', { name: 'Свободное время' }).getByRole('button')

/** Selects a day in the calendar, turning to the next month when the day is there. */
const selectDay = async (page: Page, key: string) => {
  const day = page.getByRole('button', { name: calendarDayName(key) })
  if (!(await day.isVisible())) await page.getByRole('button', { name: 'Следующий месяц' }).click()
  await day.click()
  await expect(day).toHaveAttribute('data-selected', 'true')
}

const uniqueGuestName = (prefix: string) => `${prefix} ${Date.now()}`

test('Гость выбирает время, заполняет форму и видит «Встреча забронирована»', async ({
  page,
  request,
}) => {
  const meetingType = await createMeetingType(request, {
    name: unique('Знакомство'),
    durationMinutes: 30,
  })
  const slots = await openMeetingTypePage(page, meetingType.id)
  const daySlots = slotsOfDay(slots, 3)
  const start = daySlots[Math.min(4, daySlots.length - 1)]!
  const guestName = uniqueGuestName('Анна')

  await selectDay(page, dayKey(start))
  await freeTimes(page)
    .filter({ hasText: time(start) })
    .click()

  // The form replaces the calendar; the date and the interval appear on the left.
  const end = new Date(Date.parse(start) + 30 * 60_000).toISOString()
  await expect(page.getByRole('form', { name: 'Данные Гостя' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Свободное время' })).toHaveCount(0)
  await expect(page.getByText(`${time(start)}–${time(end)}`)).toBeVisible()

  // «Изменить время» brings the calendar back.
  await page.getByRole('button', { name: 'Изменить время' }).click()
  await expect(page.getByRole('form', { name: 'Данные Гостя' })).toHaveCount(0)
  await freeTimes(page)
    .filter({ hasText: time(start) })
    .click()

  await page.getByRole('textbox', { name: 'Имя' }).fill(guestName)
  await page.getByRole('textbox', { name: 'Email' }).fill('anna@example.com')
  await page.getByRole('textbox', { name: 'Тема встречи' }).fill('Запуск проекта')
  await page.getByRole('textbox', { name: 'Комментарий' }).fill('Первая строка\nВторая строка')
  await page.getByRole('button', { name: 'Забронировать' }).click()

  await expect(page.getByRole('heading', { name: 'Встреча забронирована' })).toBeVisible()
  const details = page.locator('dl')
  await expect(details).toContainText(meetingType.name)
  await expect(details).toContainText(`${time(start)}–${time(end)}`)
  await expect(details).toContainText('Europe/Moscow GMT+3')
  await expect(details).toContainText(guestName)
  await expect(details).toContainText('anna@example.com')
  await expect(details).toContainText('Тема встречи')
  await expect(details).toContainText('Запуск проекта')
  await expect(details).toContainText('Первая строка')
  await expect(details).toContainText('Вторая строка')
  await expect(
    page.getByText('Сохраните эти данные: отдельной ссылки на Встречу нет.'),
  ).toBeVisible()

  // The booked time is gone for the next guest.
  await page.getByRole('link', { name: 'Забронировать другую встречу' }).click()
  await expect(page).toHaveURL('/book')
  const slotsAfter = await openMeetingTypePage(page, meetingType.id)
  expect(slotsAfter).not.toContain(start)
})

test('если время успели занять, Гость возвращается к календарю с сообщением и сохранённой формой', async ({
  page,
  request,
}) => {
  const meetingType = await createMeetingType(request, {
    name: unique('Консультация'),
    durationMinutes: 60,
  })
  const slots = await openMeetingTypePage(page, meetingType.id)
  const daySlots = slotsOfDay(slots, 4)
  const start = daySlots[Math.min(2, daySlots.length - 1)]!
  const guestName = uniqueGuestName('Пётр')

  await selectDay(page, dayKey(start))
  await freeTimes(page)
    .filter({ hasText: time(start) })
    .click()
  await page.getByRole('textbox', { name: 'Имя' }).fill(guestName)
  await page.getByRole('textbox', { name: 'Email' }).fill('petr@example.com')
  await page.getByRole('textbox', { name: 'Тема встречи' }).fill('Обсуждение запуска')
  await page.getByRole('textbox', { name: 'Комментарий' }).fill('Про запуск')

  // Another guest books the same time first.
  const rival = await request.post(`/api/meeting-types/${meetingType.id}/meetings`, {
    data: {
      start,
      guestName: uniqueGuestName('Соперник'),
      guestEmail: 'rival@example.com',
      guestTopic: 'Встреча соперника',
    },
  })
  expect(rival.status()).toBe(201)

  const slotsReloaded = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === `/api/meeting-types/${meetingType.id}/slots` &&
      response.request().method() === 'GET',
  )
  await page.getByRole('button', { name: 'Забронировать' }).click()
  await slotsReloaded

  await expect(page.getByRole('alert')).toHaveText(
    'Это время уже недоступно. Выберите другое время.',
  )
  // The same day stays selected, its slots come without the taken time, and no time is chosen.
  await expect(page.getByRole('button', { name: calendarDayName(dayKey(start)) })).toHaveAttribute(
    'data-selected',
    'true',
  )
  await expect(freeTimes(page).first()).toBeVisible()
  await expect(freeTimes(page).filter({ hasText: time(start) })).toHaveCount(0)
  await expect(freeTimes(page).and(page.locator('[aria-pressed="true"]'))).toHaveCount(0)
  await expect(page.getByRole('form', { name: 'Данные Гостя' })).toHaveCount(0)

  // The form keeps what the guest typed.
  await freeTimes(page).first().click()
  await expect(page.getByRole('textbox', { name: 'Имя' })).toHaveValue(guestName)
  await expect(page.getByRole('textbox', { name: 'Email' })).toHaveValue('petr@example.com')
  await expect(page.getByRole('textbox', { name: 'Тема встречи' })).toHaveValue(
    'Обсуждение запуска',
  )
  await expect(page.getByRole('textbox', { name: 'Комментарий' })).toHaveValue('Про запуск')
})

test('без темы сервер отвечает 422, ошибка показывается под полем, Встреча не создаётся', async ({
  page,
  request,
}) => {
  const meetingType = await createMeetingType(request, {
    name: unique('Без темы'),
    durationMinutes: 30,
  })
  const slots = await openMeetingTypePage(page, meetingType.id)
  const daySlots = slotsOfDay(slots, 3)
  const start = daySlots[Math.min(1, daySlots.length - 1)]!
  const guestName = uniqueGuestName('Без темы')

  await selectDay(page, dayKey(start))
  await freeTimes(page)
    .filter({ hasText: time(start) })
    .click()
  await page.getByRole('textbox', { name: 'Имя' }).fill(guestName)
  await page.getByRole('textbox', { name: 'Email' }).fill('no-topic@example.com')

  const responsePromise = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === `/api/meeting-types/${meetingType.id}/meetings` &&
      response.request().method() === 'POST',
  )
  await page.getByRole('button', { name: 'Забронировать' }).click()
  const response = await responsePromise
  expect(response.status()).toBe(422)
  expect(
    ((await response.json()) as { errors?: { guestTopic?: string[] } }).errors?.guestTopic,
  ).toEqual(['Поле «тема встречи» обязательно.'])

  const form = page.getByRole('form', { name: 'Данные Гостя' })
  await expect(form).toBeVisible()
  const error = page.getByText('Поле «тема встречи» обязательно.')
  await expect(error).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Имя' })).toHaveValue(guestName)

  // Editing the field clears its server error.
  await page.getByRole('textbox', { name: 'Тема встречи' }).fill('Исправленная тема')
  await expect(error).toHaveCount(0)

  const meetings = await request.get('/api/meetings')
  expect(meetings.status()).toBe(200)
  expect(await meetings.text()).not.toContain(guestName)
})

test('поле темы не обрезает ввод молча: 101 символ получает 422, а 100 символов с пробелами по краям бронируются', async ({
  page,
  request,
}) => {
  const meetingType = await createMeetingType(request, {
    name: unique('Длина темы'),
    durationMinutes: 30,
  })
  const slots = await openMeetingTypePage(page, meetingType.id)
  const daySlots = slotsOfDay(slots, 2)
  const start = daySlots[Math.min(3, daySlots.length - 1)]!
  const guestName = uniqueGuestName('Длина темы')

  await selectDay(page, dayKey(start))
  await freeTimes(page)
    .filter({ hasText: time(start) })
    .click()
  await page.getByRole('textbox', { name: 'Имя' }).fill(guestName)
  await page.getByRole('textbox', { name: 'Email' }).fill('topic-length@example.com')

  const topicInput = page.getByRole('textbox', { name: 'Тема встречи' })
  const tooLongTopic = 'я'.repeat(101)
  await topicInput.pressSequentially(tooLongTopic)
  await expect(topicInput).toHaveValue(tooLongTopic)

  const tooLongResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === `/api/meeting-types/${meetingType.id}/meetings` &&
      response.request().method() === 'POST',
  )
  await page.getByRole('button', { name: 'Забронировать' }).click()
  const rejected = await tooLongResponse
  expect(rejected.status()).toBe(422)
  const tooLongError = 'Поле «тема встречи» должно содержать не больше 100 символов.'
  expect(
    ((await rejected.json()) as { errors?: { guestTopic?: string[] } }).errors?.guestTopic,
  ).toEqual([tooLongError])
  await expect(page.getByText(tooLongError)).toBeVisible()

  // The field keeps the raw value with surrounding spaces; the server trims it and accepts 100 characters.
  const topic = 'я'.repeat(100)
  const paddedTopic = `  ${topic}  `
  await topicInput.fill('')
  await topicInput.pressSequentially(paddedTopic)
  await expect(topicInput).toHaveValue(paddedTopic)
  await expect(page.getByText(tooLongError)).toHaveCount(0)

  await page.getByRole('button', { name: 'Забронировать' }).click()
  await expect(page.getByRole('heading', { name: 'Встреча забронирована' })).toBeVisible()
  const details = page.locator('dl')
  await expect(details).toContainText('Тема встречи')
  await expect(details).toContainText(topic)
})

test('Гость бронирует встречу без необязательного комментария и видит тему без блока комментария', async ({
  page,
  request,
}) => {
  const meetingType = await createMeetingType(request, {
    name: unique('Без комментария'),
    durationMinutes: 30,
  })
  const slots = await openMeetingTypePage(page, meetingType.id)
  const daySlots = slotsOfDay(slots, 4)
  const start = daySlots[Math.min(1, daySlots.length - 1)]!
  const guestName = uniqueGuestName('Без комментария')

  await selectDay(page, dayKey(start))
  await freeTimes(page)
    .filter({ hasText: time(start) })
    .click()
  await page.getByRole('textbox', { name: 'Имя' }).fill(guestName)
  await page.getByRole('textbox', { name: 'Email' }).fill('no-comment@example.com')
  await page.getByRole('textbox', { name: 'Тема встречи' }).fill('Короткий вопрос')
  await page.getByRole('button', { name: 'Забронировать' }).click()

  await expect(page.getByRole('heading', { name: 'Встреча забронирована' })).toBeVisible()
  const details = page.locator('dl')
  await expect(details).toContainText('Тема встречи')
  await expect(details).toContainText('Короткий вопрос')
  await expect(details).toContainText(guestName)
  await expect(details).not.toContainText('Комментарий')
})
