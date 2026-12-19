// Moments and days in the Часовой пояс просмотра. Only IANA names and GMT offsets are shown: no
// localized city names, so a label is never ambiguous.

const MINUTE = 60_000

const dayKeyFormats = new Map<string, Intl.DateTimeFormat>()

/** Calendar date `YYYY-MM-DD` of a moment in a time zone. */
export const dayKeyOf = (moment: number, timeZone: string): string => {
  let format = dayKeyFormats.get(timeZone)
  if (!format) {
    format = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
    dayKeyFormats.set(timeZone, format)
  }
  return format.format(moment)
}

/** `09:30` in a time zone. */
export const formatTime = (moment: number, timeZone: string): string =>
  new Intl.DateTimeFormat('ru', { timeZone, hour: '2-digit', minute: '2-digit' }).format(moment)

/** `09:00–09:30`: a meeting from its start and length. */
export const formatTimeRange = (start: number, durationMinutes: number, timeZone: string): string =>
  `${formatTime(start, timeZone)}–${formatTime(start + durationMinutes * MINUTE, timeZone)}`

/** A calendar date `YYYY-MM-DD` for people: `понедельник, 7 декабря` by default. */
export const formatDayKey = (
  dayKey: string,
  options: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' },
): string =>
  new Intl.DateTimeFormat('ru', { ...options, timeZone: 'UTC' }).format(
    new Date(`${dayKey}T12:00:00Z`),
  )

/** `GMT+3`, `GMT-9:30`, `GMT+0` of a time zone at a moment. */
export const offsetLabel = (timeZone: string, at: number = Date.now()): string => {
  const name = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'shortOffset' })
    .formatToParts(at)
    .find((part) => part.type === 'timeZoneName')?.value
  return !name || name === 'GMT' ? 'GMT+0' : name
}

const offsetMinutes = (timeZone: string, at: number): number => {
  const match = /GMT([+-])(\d+)(?::(\d+))?/.exec(offsetLabel(timeZone, at))
  if (!match) return 0
  return (match[1] === '-' ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3] ?? 0))
}

/** `Europe/Moscow GMT+3`: the label of a time zone everywhere in the app. */
export const timeZoneLabel = (timeZone: string, at: number = Date.now()): string =>
  `${timeZone} ${offsetLabel(timeZone, at)}`

/** Whether the browser knows the IANA name. */
export const isKnownTimeZone = (timeZone: string): boolean => {
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone }).resolvedOptions().timeZone !== ''
  } catch {
    return false
  }
}

/** Every IANA time zone of the browser, ordered by offset now, then by name. */
export const allTimeZones = (at: number = Date.now()): string[] =>
  Intl.supportedValuesOf('timeZone')
    .map((timeZone) => ({ timeZone, offset: offsetMinutes(timeZone, at) }))
    .toSorted((a, b) => a.offset - b.offset || a.timeZone.localeCompare(b.timeZone))
    .map(({ timeZone }) => timeZone)

/** Time zones of Russia and its neighbours, and a few European ones, west to east. */
export const popularTimeZones = [
  'Europe/London',
  'Europe/Berlin',
  'Europe/Kaliningrad',
  'Europe/Minsk',
  'Europe/Moscow',
  'Asia/Tbilisi',
  'Asia/Yerevan',
  'Europe/Samara',
  'Asia/Tashkent',
  'Asia/Yekaterinburg',
  'Asia/Almaty',
  'Asia/Omsk',
  'Asia/Novosibirsk',
  'Asia/Krasnoyarsk',
  'Asia/Irkutsk',
  'Asia/Yakutsk',
  'Asia/Vladivostok',
  'Asia/Magadan',
  'Asia/Kamchatka',
]

export interface SlotDay {
  /** Calendar date `YYYY-MM-DD` in the viewing time zone. */
  key: string
  /** Starts of the free slots of the day, in milliseconds, ascending. */
  slots: number[]
}

/**
 * The days of the booking window in the viewing time zone with their free slots. The window edges are
 * owner-time-zone midnights, so in another time zone the first and the last day may be partial, and the
 * slots of one owner workday may fall on two dates.
 */
export const groupSlotsByDay = (
  slots: readonly string[],
  bookingWindow: { start: string; end: string },
  timeZone: string,
): SlotDay[] => {
  const start = Date.parse(bookingWindow.start)
  const end = Date.parse(bookingWindow.end)
  const days = new Map<string, SlotDay>()
  // Quarter-hour steps visit every date the window touches: offsets are whole quarter hours.
  for (let moment = start; moment < end; moment += 15 * MINUTE) {
    const key = dayKeyOf(moment, timeZone)
    if (!days.has(key)) days.set(key, { key, slots: [] })
  }
  for (const slot of slots) {
    const moment = Date.parse(slot)
    days.get(dayKeyOf(moment, timeZone))?.slots.push(moment)
  }
  return [...days.values()]
}
