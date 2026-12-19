// Fields of a new Тип встречи: the rules and texts of the server (backend/app/Http/Requests/
// CreateMeetingTypeRequest.php, backend/lang/ru/validation.php), so the browser shows the same errors early.

export interface MeetingTypeFields {
  id: string
  name: string
  description: string
  /** Undefined while the number field is empty. */
  durationMinutes: number | undefined
}

export type MeetingTypeFieldName = keyof MeetingTypeFields

export interface MeetingTypeFieldError {
  name: MeetingTypeFieldName
  message: string
}

const ID_FORMAT = /^[a-z0-9]+(-[a-z0-9]+)*$/

export const ID_FORMAT_MESSAGE =
  'Только строчные латинские буквы, цифры и дефис; дефис не в начале, не в конце и не два подряд.'

const MIN_DURATION = 5
const MAX_DURATION = 720

/** Errors of the fields; the server trims strings, so do the checks. */
export const validateMeetingTypeFields = (fields: MeetingTypeFields): MeetingTypeFieldError[] => {
  const errors: MeetingTypeFieldError[] = []
  const id = fields.id.trim()
  if (!id) errors.push({ name: 'id', message: 'Поле «идентификатор» обязательно.' })
  else if (id.length < 3)
    errors.push({
      name: 'id',
      message: 'Поле «идентификатор» должно содержать не меньше 3 символов.',
    })
  else if (id.length > 64)
    errors.push({
      name: 'id',
      message: 'Поле «идентификатор» должно содержать не больше 64 символов.',
    })
  else if (!ID_FORMAT.test(id)) errors.push({ name: 'id', message: ID_FORMAT_MESSAGE })

  const name = fields.name.trim()
  if (!name) errors.push({ name: 'name', message: 'Поле «название» обязательно.' })
  else if (name.length > 100)
    errors.push({
      name: 'name',
      message: 'Поле «название» должно содержать не больше 100 символов.',
    })

  if (fields.description.trim().length > 1000)
    errors.push({
      name: 'description',
      message: 'Поле «описание» должно содержать не больше 1000 символов.',
    })

  const duration = fields.durationMinutes
  if (duration === undefined || duration === null || Number.isNaN(duration))
    errors.push({ name: 'durationMinutes', message: 'Поле «длительность» обязательно.' })
  else if (!Number.isInteger(duration))
    errors.push({
      name: 'durationMinutes',
      message: 'Поле «длительность» должно быть целым числом.',
    })
  else if (duration < MIN_DURATION || duration > MAX_DURATION)
    errors.push({
      name: 'durationMinutes',
      message: `Поле «длительность» должно быть от ${MIN_DURATION} до ${MAX_DURATION}.`,
    })

  return errors
}

const TRANSLITERATION: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'e',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'kh',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'shch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
}

/**
 * An identifier suggested by a name: Russian transliterated, lower case, any other characters become single
 * hyphens, at most 64 characters: «Разбор кода 2» → `razbor-koda-2`.
 */
export const identifierFromName = (name: string): string =>
  [...name.toLowerCase()]
    .map((character) => TRANSLITERATION[character] ?? character)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/, '')
