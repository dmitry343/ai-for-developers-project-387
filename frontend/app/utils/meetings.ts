// Предстоящие встречи of the owner, grouped by the days of the Часовой пояс просмотра.

import type { Meeting } from '~/api/generated'

const DAY = 24 * 60 * 60_000

export interface MeetingDay {
  /** Calendar date `YYYY-MM-DD` in the viewing time zone. */
  key: string
  /** Meetings that start on this date, in the order of the list. */
  meetings: Meeting[]
}

/** Meetings (ordered by start) grouped by the date of their start in the viewing time zone. */
export const groupMeetingsByDay = (
  meetings: readonly Meeting[],
  timeZone: string,
): MeetingDay[] => {
  const days = new Map<string, MeetingDay>()
  for (const meeting of meetings) {
    const key = dayKeyOf(Date.parse(meeting.start), timeZone)
    const day = days.get(key) ?? { key, meetings: [] }
    day.meetings.push(meeting)
    days.set(key, day)
  }
  return [...days.values()]
}

/** Whether a meeting goes on at a moment: `[start, end)`. */
export const isInProgress = (meeting: Meeting, now: number): boolean =>
  Date.parse(meeting.start) <= now && now < Date.parse(meeting.end)

/** `Сегодня` or `Завтра` for those dates in the viewing time zone, otherwise null. */
export const relativeDayName = (dayKey: string, timeZone: string, now: number): string | null => {
  if (dayKey === dayKeyOf(now, timeZone)) return 'Сегодня'
  if (dayKey === dayKeyOf(now + DAY, timeZone)) return 'Завтра'
  return null
}

/** `Сегодня · понедельник, 7 декабря`, `Среда, 9 декабря`: the heading of a day of meetings. */
export const meetingDayHeading = (dayKey: string, timeZone: string, now: number): string => {
  const date = formatDayKey(dayKey)
  const relative = relativeDayName(dayKey, timeZone, now)
  return relative ? `${relative} · ${date}` : date.charAt(0).toUpperCase() + date.slice(1)
}
