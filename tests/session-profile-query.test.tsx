import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

const { profileRequest, logoutRequest, ApiRequestError } = vi.hoisted(() => {
  class MockApiRequestError extends Error {
    status: number
    constructor(status: number) {
      super(`Request failed with status ${status}`)
      this.status = status
    }
  }
  return { profileRequest: vi.fn(), logoutRequest: vi.fn(), ApiRequestError: MockApiRequestError }
})
vi.mock("../src/api/client", () => ({ ApiRequestError, profile: profileRequest, logout: logoutRequest }))

const { profileQueryKey, useLogoutMutation, useProfileQuery } = await import("../src/features/auth/sessionApi")

let queryClient: QueryClient
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
)

beforeEach(() => {
  profileRequest.mockReset()
  logoutRequest.mockReset()
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 10_000 } } })
})

afterEach(() => cleanup())

test("profile query caches the current session and refetches on demand", async () => {
  profileRequest.mockResolvedValue({ data: { id: "user-1", roles: [], organizations: [] } })
  const query = renderHook(() => useProfileQuery(), { wrapper })

  await waitFor(() => expect(query.result.current.data?.id).toBe("user-1"))
  expect(queryClient.getQueryData(profileQueryKey)).toEqual({ id: "user-1", roles: [], organizations: [] })
  await query.result.current.refetch()
  expect(profileRequest).toHaveBeenCalledTimes(2)
  query.unmount()
})

test("an unauthenticated profile response resolves to a signed-out session", async () => {
  profileRequest.mockRejectedValue(new ApiRequestError(401))
  const query = renderHook(() => useProfileQuery(), { wrapper })

  await waitFor(() => expect(query.result.current.isSuccess).toBe(true))
  expect(query.result.current.data).toBeNull()
  query.unmount()
})

test("unexpected profile failures stay visible to the session retry UI", async () => {
  profileRequest.mockRejectedValue(new Error("Network error"))
  const query = renderHook(() => useProfileQuery(), { wrapper })

  await waitFor(() => expect(query.result.current.isError).toBe(true))
  expect(query.result.current.data).toBeUndefined()
  query.unmount()
})

test("successful logout clears the TanStack profile cache", async () => {
  logoutRequest.mockResolvedValue(undefined)
  queryClient.setQueryData(profileQueryKey, { id: "user-1", roles: [], organizations: [] })
  const mutation = renderHook(() => useLogoutMutation(), { wrapper })

  await mutation.result.current.mutateAsync()
  expect(queryClient.getQueryData(profileQueryKey)).toBeNull()
  expect(logoutRequest).toHaveBeenCalledOnce()
  mutation.unmount()
})

test("failed logout keeps the cached profile and exposes the mutation error", async () => {
  logoutRequest.mockRejectedValue(new Error("Network error"))
  queryClient.setQueryData(profileQueryKey, { id: "user-1", roles: [], organizations: [] })
  const mutation = renderHook(() => useLogoutMutation(), { wrapper })

  await expect(mutation.result.current.mutateAsync()).rejects.toThrow("Network error")
  await waitFor(() => expect(mutation.result.current.isError).toBe(true))
  expect(queryClient.getQueryData<{ id: string }>(profileQueryKey)?.id).toBe("user-1")
  mutation.unmount()
})
