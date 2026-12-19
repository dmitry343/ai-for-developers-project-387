import { expect, test, type Page } from '@playwright/test'
import { createMeetingType, unique, type Slots } from './support/api'

// The meeting type page /book/{id} on meeting types each test creates through the API. The backend runs on
// real time, so the tests take the free slots from the page's own API response and only state what follows
// from them in the viewing time zone.

/** Opens a meeting type page and returns the free slots the page itself received. */
const openMeetingTypePage = async (page: Page, id: string): Promise<Slots> => {
  const slotsResponse = page.waitForResponse(
    (response) => new URL(response.url()).pathname === `/api/meeting-types/${id}/slots`,
  )
  await page.goto(`/book/${id}`)
  return (await (await slotsResponse).json()) as Slots
}

const time = (moment: string, timeZone: string) =>
  new Intl.DateTimeFormat('ru', { timeZone, hour: '2-digit', minute: '2-digit' }).format(
    Date.parse(moment),
  )

const dayKey = (moment: string, timeZone: string) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(Date.parse(moment))

/** The accessible name of a calendar day: «вторник, 8 декабря 2026 г.». */
const calendarDayName = (key: string) =>
  new Intl.DateTimeFormat('ru', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${key}T12:00:00Z`))

/** `GMT+13` of a time zone now: Pacific/Auckland is GMT+13 in its summer and GMT+12 in its winter. */
const offsetNow = (timeZone: string) =>
  new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'shortOffset' })
    .formatToParts(Date.now())
    .find((part) => part.type === 'timeZoneName')!.value

/**
 * The slots of the next whole owner working day: the first day with free slots after today in the owner
 * time zone. Today has only the slots that have not passed yet, so what is left of it depends on the time of
 * the run.
 */
const nextWorkdaySlots = (slots: string[], ownerTimeZone: string): string[] => {
  const today = dayKey(new Date().toISOString(), ownerTimeZone)
  const day = slots.map((slot) => dayKey(slot, ownerTimeZone)).find((key) => key > today)
  if (!day) throw new Error(`No day with free slots after ${today}`)
  return slots.filter((slot) => dayKey(slot, ownerTimeZone) === day)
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

const chooseTimeZone = async (page: Page, search: string, label: string) => {
  await page.getByRole('button', { name: 'Часовой пояс просмотра' }).click()
  await page.getByPlaceholder('Поиск пояса, например Moscow').fill(search)
  await page.getByRole('option', { name: label, exact: true }).first().click()
}

test('Гость из каталога переходит на страницу Типа встречи и видит Свободные слоты', async ({
  page,
  request,
}) => {
  const meetingType = await createMeetingType(request, {
    name: unique('Знакомство'),
    durationMinutes: 30,
    description: 'Короткий звонок, чтобы познакомиться',
  })
  await page.goto('/book')
  await page.getByRole('link', { name: new RegExp(meetingType.name) }).click()

  await expect(page).toHaveURL(`/book/${meetingType.id}`)
  await expect(page.getByRole('heading', { level: 1, name: meetingType.name })).toBeVisible()
  await expect(page.getByText('30 мин', { exact: true })).toBeVisible()
  await expect(page.getByText('Короткий звонок, чтобы познакомиться')).toBeVisible()
  await expect(page.getByText('Зачёркнуты дни без свободного времени.')).toBeVisible()
  await expect(freeTimes(page).first()).toBeVisible()

  await page.getByRole('link', { name: '← Все типы встреч' }).click()
  await expect(page).toHaveURL('/book')
})

test('по умолчанию выбран первый день со Свободными слотами, время — в поясе устройства', async ({
  page,
  request,
}) => {
  const meetingType = await createMeetingType(request, { durationMinutes: 60 })
  const { slots, ownerTimeZone } = await openMeetingTypePage(page, meetingType.id)
  const first = slots[0]!

  expect(ownerTimeZone).toBe('Europe/Moscow')
  await expect(
    page.getByRole('button', { name: calendarDayName(dayKey(first, 'Europe/Moscow')) }),
  ).toHaveAttribute('data-selected', 'true')
  await expect(freeTimes(page).first()).toHaveText(time(first, 'Europe/Moscow'))
  await expect(page.getByRole('button', { name: 'Часовой пояс просмотра' })).toContainText(
    'Europe/Moscow GMT+3',
  )
})

test('смена Часового пояса просмотра сдвигает время и переживает перезагрузку', async ({
  page,
  request,
}) => {
  const meetingType = await createMeetingType(request)
  const { slots } = await openMeetingTypePage(page, meetingType.id)
  const first = slots[0]!
  await expect(freeTimes(page).first()).toHaveText(time(first, 'Europe/Moscow'))

  await chooseTimeZone(page, 'novosib', 'Asia/Novosibirsk GMT+7')

  // Novosibirsk is four hours ahead: the first slot moves within the same date.
  await expect(freeTimes(page).first()).toHaveText(time(first, 'Asia/Novosibirsk'))
  await expect(page.getByText('Выбрано вручную')).toBeVisible()

  await page.reload()
  await expect(freeTimes(page).first()).toHaveText(time(first, 'Asia/Novosibirsk'))
  await expect(page.getByRole('button', { name: 'Часовой пояс просмотра' })).toContainText(
    'Asia/Novosibirsk GMT+7',
  )

  await page.getByRole('button', { name: 'вернуть пояс устройства' }).click()
  await expect(freeTimes(page).first()).toHaveText(time(first, 'Europe/Moscow'))
  await expect(page.getByText('Выбрано вручную')).toHaveCount(0)
})

test.describe('Гость в Pacific/Auckland', () => {
  test.use({ timezoneId: 'Pacific/Auckland' })

  test('слоты одного рабочего дня Владельца попадают на две даты', async ({ page, request }) => {
    const meetingType = await createMeetingType(request)
    const { slots, ownerTimeZone } = await openMeetingTypePage(page, meetingType.id)
    // A whole owner workday: its first slots are the Auckland evening, its last ones fall after midnight.
    const daySlots = nextWorkdaySlots(slots, ownerTimeZone)
    const evening = daySlots.find(
      (slot) => dayKey(slot, 'Pacific/Auckland') === dayKey(daySlots[0]!, 'Pacific/Auckland'),
    )!
    const afterMidnight = daySlots.findLast(
      (slot) => dayKey(slot, 'Pacific/Auckland') !== dayKey(evening, 'Pacific/Auckland'),
    )!
    expect(afterMidnight).toBeDefined()

    await expect(page.getByRole('button', { name: 'Часовой пояс просмотра' })).toContainText(
      `Pacific/Auckland ${offsetNow('Pacific/Auckland')}`,
    )

    await selectDay(page, dayKey(evening, 'Pacific/Auckland'))
    await expect(
      freeTimes(page).filter({ hasText: time(evening, 'Pacific/Auckland') }),
    ).toHaveCount(1)

    await selectDay(page, dayKey(afterMidnight, 'Pacific/Auckland'))
    await expect(
      freeTimes(page).filter({ hasText: time(afterMidnight, 'Pacific/Auckland') }),
    ).toHaveCount(1)
  })
})

test('страница Типа встречи открывается по прямой ссылке и переживает перезагрузку', async ({
  page,
  request,
}) => {
  const meetingType = await createMeetingType(request, { name: unique('Прямая ссылка') })
  for (const load of [() => page.goto(`/book/${meetingType.id}`), () => page.reload()]) {
    await load()
    await expect(page.getByRole('heading', { level: 1, name: meetingType.name })).toBeVisible()
    await expect(freeTimes(page).first()).toBeVisible()
  }
})

test('для неизвестного Типа встречи Гость видит «Тип встречи не найден» и ссылку в каталог', async ({
  page,
}) => {
  await page.goto('/book/no-such-type')
  await expect(page.getByRole('heading', { level: 1, name: 'Тип встречи не найден' })).toBeVisible()

  await page.getByRole('link', { name: 'Все типы встреч' }).click()
  await expect(page).toHaveURL('/book')
})

test.describe('ширина телефона', () => {
  test.use({ viewport: { width: 360, height: 780 } })

  test('страница Типа встречи не прокручивается по горизонтали', async ({ page, request }) => {
    const meetingType = await createMeetingType(request, { durationMinutes: 60 })
    await openMeetingTypePage(page, meetingType.id)
    await expect(freeTimes(page).first()).toBeVisible()

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })
})
