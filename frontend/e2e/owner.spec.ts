import { expect, test, type Page } from '@playwright/test'
import { bookMeeting, createMeetingType, freeSlotsOf, unique } from './support/api'

// The owner section on the real backend. Every test creates its own meeting type and books with unique guest
// names; meetings take time from every type, so the tests book days of their own (6th to 8th day with free
// slots), away from the days the guest specs use.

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

/** `GMT+13` of a time zone now: Pacific/Auckland is GMT+13 in its summer and GMT+12 in its winter. */
const offsetNow = (timeZone: string) =>
  new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'shortOffset' })
    .formatToParts(Date.now())
    .find((part) => part.type === 'timeZoneName')!.value

/** `9 декабря`: the part of a day heading that does not depend on today. */
const dayAndMonth = (key: string) =>
  new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(
    new Date(`${key}T12:00:00Z`),
  )

/** The slots of the n-th day (from 0) that has free slots, days counted in the owner time zone. */
const slotsOfDay = (slots: string[], index: number): string[] => {
  const days = [...new Set(slots.map((slot) => dayKey(slot, 'Europe/Moscow')))]
  const day = days[index]
  if (!day) throw new Error(`No day number ${index} with free slots`)
  return slots.filter((slot) => dayKey(slot, 'Europe/Moscow') === day)
}

/** The group of a day: its heading reads `Среда, 9 декабря 3` or `Сегодня · среда, 9 декабря 3`. */
const meetingDay = (page: Page, key: string) =>
  page.getByRole('region', { name: new RegExp(`\\s${dayAndMonth(key)}\\s`) })

const meetingRow = (page: Page, guestName: string) =>
  page.getByRole('listitem').filter({ hasText: guestName })

const chooseTimeZone = async (page: Page, search: string, label: string) => {
  await page.getByRole('button', { name: 'Часовой пояс просмотра' }).click()
  await page.getByPlaceholder('Поиск пояса, например Moscow').fill(search)
  await page.getByRole('option', { name: label, exact: true }).first().click()
}

test('Владелец открывает раздел по ссылке «Для владельца» и видит забронированную Встречу', async ({
  page,
  request,
}) => {
  const meetingType = await createMeetingType(request, { name: 'Разбор задачи' })
  const start = slotsOfDay(await freeSlotsOf(request, meetingType.id), 5)[1]!
  const guestName = unique('Анна')
  const meeting = await bookMeeting(request, meetingType.id, {
    start,
    guestName,
    guestEmail: 'anna@example.com',
    guestTopic: 'Подготовиться к разговору',
    guestComment: 'Первая строка\nВторая строка',
  })

  await page.goto('/book')
  await page.getByRole('banner').getByRole('link', { name: 'Для владельца' }).click()

  // /owner leads to the meetings tab.
  await expect(page).toHaveURL('/owner/meetings')
  await expect(page.getByText('Раздел владельца')).toBeVisible()
  const tabs = page.getByRole('navigation', { name: 'Раздел владельца' })
  await expect(tabs.getByRole('link', { name: 'Встречи' })).toHaveAttribute('aria-current', 'page')
  await expect(tabs.getByRole('link', { name: 'Типы встреч' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: 'Предстоящие встречи' })).toBeVisible()
  await expect(page.getByText(/^Всего: \d+$/)).toBeVisible()

  const day = meetingDay(page, dayKey(meeting.start, 'Europe/Moscow'))
  const row = meetingRow(page, guestName)
  await expect(day.getByRole('heading', { level: 2 })).toContainText(/\d+$/)
  await expect(day.getByText(guestName)).toBeVisible()
  await expect(row).toContainText(
    `${time(meeting.start, 'Europe/Moscow')}–${time(meeting.end, 'Europe/Moscow')}`,
  )
  await expect(row).toContainText('Разбор задачи')
  await expect(row.getByText('Тема встречи')).toBeVisible()
  await expect(row).toContainText('Подготовиться к разговору')
  await expect(row.getByRole('link', { name: 'anna@example.com' })).toHaveAttribute(
    'href',
    'mailto:anna@example.com',
  )
  // The comment keeps its line break.
  await expect(row.getByText('Первая строка')).toHaveCSS('white-space', 'pre-line')
  await expect(row).toContainText('Вторая строка')
  await expect(row.getByText('Идёт сейчас')).toHaveCount(0)

  await tabs.getByRole('link', { name: 'Типы встреч' }).click()
  await expect(page).toHaveURL('/owner/meeting-types')
  await expect(page.getByRole('heading', { level: 1, name: 'Типы встреч' })).toBeVisible()
})

test('Владелец видит тему новой Встречи, а историческая Встреча без темы идёт без подписи и null', async ({
  page,
  request,
}) => {
  const meetingType = await createMeetingType(request)
  const start = slotsOfDay(await freeSlotsOf(request, meetingType.id), 5)[2]!
  const guestName = unique('Тема')
  await bookMeeting(request, meetingType.id, {
    start,
    guestName,
    guestTopic: 'Обсудить релиз',
  })

  await page.goto('/owner/meetings')
  const row = meetingRow(page, guestName)
  await expect(row).toBeVisible()
  await expect(row.getByText('Тема встречи')).toBeVisible()
  await expect(row).toContainText('Обсудить релиз')
  // The comment is optional: no block without a comment.
  await expect(row).not.toContainText('Комментарий')

  const historical = meetingRow(page, 'Гость исторической встречи')
  await expect(historical).toBeVisible()
  await expect(historical).toContainText('Комментарий исторической встречи')
  await expect(historical).not.toContainText('Тема встречи')
  await expect(historical).not.toContainText('null')
})

test('Владелец создаёт Тип встречи в модальном окне и переходит на страницу для Гостей', async ({
  page,
}) => {
  const suffix = Date.now()
  const name = `Разбор кода ${suffix}`
  const id = `razbor-koda-${suffix}`

  await page.goto('/owner/meeting-types')
  await page.getByRole('button', { name: 'Создать тип встречи' }).click()
  const dialog = page.getByRole('dialog', { name: 'Новый тип встречи' })
  await expect(dialog).toBeVisible()

  // The identifier follows the name.
  await dialog.getByRole('textbox', { name: 'Название' }).fill(name)
  await expect(dialog.getByRole('textbox', { name: 'Идентификатор' })).toHaveValue(id)
  await expect(dialog.getByText('/book/', { exact: true })).toBeVisible()

  // Neither a click outside nor Escape closes the window.
  await page.mouse.click(5, 5)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeVisible()

  await dialog.getByRole('button', { name: '45 минут' }).click()
  await expect(dialog.getByRole('spinbutton', { name: 'Длительность, минут' })).toHaveValue('45')
  await dialog.getByRole('textbox', { name: 'Описание' }).fill('Смотрим ваш код\nи обсуждаем')
  await expect(dialog.getByText('27 / 1000')).toBeVisible()
  await dialog.getByRole('button', { name: 'Создать', exact: true }).click()

  await expect(dialog).toHaveCount(0)
  // The new meeting type is the last one, highlighted.
  const created = page.getByRole('list', { name: 'Типы встреч' }).getByRole('listitem').last()
  await expect(created).toContainText(name)
  await expect(created).toContainText('45 мин')
  await expect(created).toContainText('Смотрим ваш код')
  await expect(created).toHaveAttribute('data-created', 'true')
  await expect(created.getByRole('link', { name: `/book/${id}` })).toHaveAttribute(
    'href',
    `/book/${id}`,
  )

  const toasts = page.getByRole('region', { name: /^Уведомления/ })
  await expect(toasts).toContainText('Тип встречи создан')
  await toasts.getByRole('link', { name: 'Страница для Гостей' }).click()

  await expect(page).toHaveURL(`/book/${id}`)
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
  await expect(page.getByText('45 мин', { exact: true })).toBeVisible()
})

test('форма Типа встречи проверяет поля при уходе с поля, а занятый идентификатор показывает под полем', async ({
  page,
}) => {
  await page.goto('/owner/meeting-types')
  await page.getByRole('button', { name: 'Создать тип встречи' }).click()
  const dialog = page.getByRole('dialog', { name: 'Новый тип встречи' })

  // Leaving the empty name shows the server's own message.
  await dialog.getByRole('textbox', { name: 'Название' }).focus()
  await dialog.getByRole('textbox', { name: 'Идентификатор' }).focus()
  await expect(dialog.getByText('Поле «название» обязательно.')).toBeVisible()

  // Typing does not check the field; leaving it does.
  await dialog.getByRole('textbox', { name: 'Название' }).fill('Ещё одно знакомство')
  await expect(dialog.getByText('Поле «название» обязательно.')).toBeVisible()
  await dialog.getByRole('textbox', { name: 'Название' }).blur()
  await expect(dialog.getByText('Поле «название» обязательно.')).toHaveCount(0)
  // A manual edit stops the identifier from following the name.
  await dialog.getByRole('textbox', { name: 'Идентификатор' }).fill('intro')
  await dialog.getByRole('textbox', { name: 'Название' }).fill('Другое название')
  await expect(dialog.getByRole('textbox', { name: 'Идентификатор' })).toHaveValue('intro')

  await dialog.getByRole('button', { name: 'Создать', exact: true }).click()
  await expect(dialog.getByText('Этот идентификатор уже занят. Выберите другой.')).toBeVisible()
  await expect(dialog.getByRole('textbox', { name: 'Название' })).toHaveValue('Другое название')

  // × closes the window.
  await dialog.getByRole('button', { name: 'Закрыть' }).click()
  await expect(dialog).toHaveCount(0)
})

test('Часовой пояс просмотра действует в разделе Владельца и общий с гостевыми страницами', async ({
  page,
  request,
}) => {
  const meetingType = await createMeetingType(request)
  const start = slotsOfDay(await freeSlotsOf(request, meetingType.id), 6)[0]!
  const guestName = unique('Илья')
  const meeting = await bookMeeting(request, meetingType.id, {
    start,
    guestName,
    guestTopic: 'Короткий звонок',
  })

  await page.goto('/owner/meetings')
  const row = meetingRow(page, guestName)
  await expect(row).toContainText(time(meeting.start, 'Europe/Moscow'))

  await chooseTimeZone(page, 'novosib', 'Asia/Novosibirsk GMT+7')
  await expect(row).toContainText(
    `${time(meeting.start, 'Asia/Novosibirsk')}–${time(meeting.end, 'Asia/Novosibirsk')}`,
  )

  await page.reload()
  await expect(meetingRow(page, guestName)).toContainText(time(meeting.start, 'Asia/Novosibirsk'))

  // The same choice holds on the guest pages of this device.
  await page.goto(`/book/${meetingType.id}`)
  await expect(page.getByRole('button', { name: 'Часовой пояс просмотра' })).toContainText(
    'Asia/Novosibirsk GMT+7',
  )
})

test.describe('Владелец в Pacific/Auckland', () => {
  test.use({ timezoneId: 'Pacific/Auckland' })

  test('Встреча после полуночи Окленда попадает в группу следующего дня', async ({
    page,
    request,
  }) => {
    const meetingType = await createMeetingType(request)
    const daySlots = slotsOfDay(await freeSlotsOf(request, meetingType.id), 7)
    // A day after today, so a whole workday. Moscow morning is the Auckland evening; from 14:00 in Moscow
    // (15:00 in the Auckland winter) it is the next day in Auckland.
    const evening = daySlots[0]!
    const afterMidnight = daySlots.find(
      (slot) => dayKey(slot, 'Pacific/Auckland') !== dayKey(evening, 'Pacific/Auckland'),
    )!
    expect(afterMidnight).toBeDefined()
    const eveningGuest = unique('Вечер')
    const afterMidnightGuest = unique('Ночь')
    await bookMeeting(request, meetingType.id, {
      start: evening,
      guestName: eveningGuest,
      guestTopic: 'Вечерняя встреча',
    })
    await bookMeeting(request, meetingType.id, {
      start: afterMidnight,
      guestName: afterMidnightGuest,
      guestTopic: 'Ночная встреча',
    })

    await page.goto('/owner/meetings')
    await expect(page.getByRole('button', { name: 'Часовой пояс просмотра' })).toContainText(
      `Pacific/Auckland ${offsetNow('Pacific/Auckland')}`,
    )

    const eveningDay = meetingDay(page, dayKey(evening, 'Pacific/Auckland'))
    const nextDay = meetingDay(page, dayKey(afterMidnight, 'Pacific/Auckland'))
    await expect(eveningDay.getByText(eveningGuest)).toBeVisible()
    await expect(eveningDay.getByText(afterMidnightGuest)).toHaveCount(0)
    await expect(nextDay.getByText(afterMidnightGuest)).toBeVisible()
    await expect(meetingRow(page, afterMidnightGuest)).toContainText(
      time(afterMidnight, 'Pacific/Auckland'),
    )
  })
})

test('раздел Владельца открывается по прямой ссылке и переживает перезагрузку', async ({
  page,
}) => {
  for (const load of [() => page.goto('/owner/meetings'), () => page.reload()]) {
    await load()
    await expect(page).toHaveURL('/owner/meetings')
    await expect(page.getByRole('heading', { level: 1, name: 'Предстоящие встречи' })).toBeVisible()
  }
  for (const load of [() => page.goto('/owner/meeting-types'), () => page.reload()]) {
    await load()
    await expect(page.getByRole('heading', { level: 1, name: 'Типы встреч' })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Типы встреч' })).toContainText('/book/intro')
  }
  await page.goto('/owner')
  await expect(page).toHaveURL('/owner/meetings')
})

test.describe('ширина телефона', () => {
  test.use({ viewport: { width: 360, height: 780 } })

  test('Встречи идут колонками друг под другом без горизонтальной прокрутки', async ({
    page,
    request,
  }) => {
    const meetingType = await createMeetingType(request)
    const start = slotsOfDay(await freeSlotsOf(request, meetingType.id), 5)[3]!
    const guestName = unique('Сергей')
    await bookMeeting(request, meetingType.id, {
      start,
      guestName,
      guestEmail: 'sergey.ivanov.long.address@subdomain.example.com',
      guestTopic: 'Длинная тема встречи '.repeat(4),
      guestComment: 'Длинный комментарий '.repeat(10),
    })

    await page.goto('/owner/meetings')
    const row = meetingRow(page, guestName)
    await expect(row).toBeVisible()
    await expect(row.getByText('Тема встречи', { exact: true })).toBeVisible()
    await expect(row).toContainText('Длинная тема встречи')
    await expect(row).toContainText('Длинный комментарий')

    // The interval is above the guest.
    const interval = await row.getByText(time(start, 'Europe/Moscow')).boundingBox()
    const guest = await row.getByText(guestName).boundingBox()
    expect(guest!.y).toBeGreaterThan(interval!.y + interval!.height - 1)

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })
})
