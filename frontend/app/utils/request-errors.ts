import type { Error as ApiError } from '~/api/generated'

// The client's own texts for a failed request, chosen by the contract's `code`; the server's `message`
// is only the fallback for a code without a text here.
export const REQUEST_FAILED = 'Не удалось выполнить запрос. Попробуйте ещё раз.'
export const SLOT_UNAVAILABLE = 'Это время уже недоступно. Выберите другое время.'

// The text of a failed request that is not a field error: no answer at all, 409, 503, 500 or another code.
export const requestErrorMessage = (error: ApiError | undefined): string => {
  if (!error) return REQUEST_FAILED
  switch (error.code) {
    case 'service_unavailable':
    case 'internal_error':
      return REQUEST_FAILED
    case 'slot_unavailable':
      return SLOT_UNAVAILABLE
    default:
      return error.message || REQUEST_FAILED
  }
}
