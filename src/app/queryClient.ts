import { QueryClient } from "@tanstack/react-query"

import { ApiRequestError } from "@/api/client"

export const shouldRetryQuery = (failureCount: number, error: unknown) => {
  if (failureCount >= 2 || (error instanceof DOMException && error.name === "AbortError")) return false
  return !(error instanceof ApiRequestError) || error.status >= 500
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: shouldRetryQuery,
      refetchOnWindowFocus: false,
      gcTime: 5 * 60 * 1000,
    },
  },
})
