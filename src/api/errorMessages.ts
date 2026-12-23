import { ApiRequestError } from "@/api/client"
import { isSessionError } from "@/features/auth/sessionErrors"
import { t } from "@/i18n/messages"

type ErrorMessageOptions = {
  fallback: string
  api?: string
  byStatus?: Partial<Record<number, string>>
  session?: string
}

/** Maps known API conditions to the existing localized UI copy. */
export const apiErrorMessage = (failure: unknown, options: ErrorMessageOptions): string => {
  if (failure instanceof ApiRequestError) {
    if (isSessionError(failure) && options.session) return options.session
    return options.byStatus?.[failure.status] ?? options.api ?? options.fallback
  }
  return options.fallback
}
