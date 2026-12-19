/**
 * Meeting length for people: `30 мин`, `1 ч`, `1 ч 30 мин`, `4 ч`.
 */
export const formatDuration = (minutes: number): string => {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return `${rest} мин`
  return rest === 0 ? `${hours} ч` : `${hours} ч ${rest} мин`
}
