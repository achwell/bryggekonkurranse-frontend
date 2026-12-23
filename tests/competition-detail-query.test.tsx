import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { ApiRequestError } from "../src/api/client"
import { competitionDetailKeys, useCompetitionByIdQuery } from "../src/features/competitions/competitionsApi"

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
)

beforeEach(() => {
  queryClient.clear()
  vi.unstubAllGlobals()
})

afterEach(cleanup)

test("competition detail waits until selected and keeps each competition under its own key", async () => {
  const requestedIds: string[] = []
  const fetchMock = vi.fn(async (request: Request) => {
    const id = new URL(request.url).pathname.split("/").at(-1)
    if (!id) throw new Error("Competition id is missing from request URL")
    requestedIds.push(id)
    return new Response(JSON.stringify({ id, name: "Competition " + id }), {
      headers: { "content-type": "application/json" },
    })
  })
  vi.stubGlobal("fetch", fetchMock)

  const query = renderHook(({ id, enabled }) => useCompetitionByIdQuery(id, enabled), {
    initialProps: { id: "", enabled: false },
    wrapper,
  })
  expect(query.result.current.fetchStatus).toBe("idle")
  expect(fetchMock).not.toHaveBeenCalled()

  query.rerender({ id: "competition-1", enabled: true })
  await waitFor(() => expect(query.result.current.data?.name).toBe("Competition competition-1"))
  query.rerender({ id: "competition-2", enabled: true })
  await waitFor(() => expect(query.result.current.data?.id).toBe("competition-2"))

  expect(requestedIds).toEqual(["competition-1", "competition-2"])
  expect(competitionDetailKeys.detail("competition-1")).not.toEqual(competitionDetailKeys.detail("competition-2"))
  query.unmount()
})

test("competition detail preserves the API 404 status for not-found routing", async () => {
  vi.stubGlobal("fetch", async () => new Response("Not found", { status: 404 }))

  const query = renderHook(() => useCompetitionByIdQuery("missing"), { wrapper })
  await waitFor(() => expect(query.result.current.isError).toBe(true))
  const error = query.result.current.error
  expect(error).toBeInstanceOf(ApiRequestError)
  if (!(error instanceof ApiRequestError)) throw new Error("Expected an API request error")
  expect(error.status).toBe(404)
  query.unmount()
})
