import { AuthRequestError } from "@/api/client"

export const isSessionError = (failure: unknown): boolean =>
  failure instanceof AuthRequestError && (failure.status === 401 || failure.status === 403)

export const refreshSessionOnError = async (failure: unknown, refreshSession: () => Promise<void>) => {
  if (isSessionError(failure)) await refreshSession().catch(() => {})
}
