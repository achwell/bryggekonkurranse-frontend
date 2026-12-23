import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import {
  beerEntryKeys,
  invalidateBeerEntries,
  useBeerEntriesQuery,
  useBeerEntriesPageQuery,
} from "../src/features/competitions/beerEntriesApi"

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
)

beforeEach(() => {
  queryClient.clear()
  vi.unstubAllGlobals()
})

afterEach(cleanup)

test("entry mutations invalidate every visible page for their competition only", async () => {
  const calls = new Map()
  vi.stubGlobal("fetch", async (request: Request) => {
    const url = new URL(request.url)
    const competitionId = url.pathname.split("/")[4]
    const page = Number(url.searchParams.get("page"))
    const key = competitionId + ":" + page
    calls.set(key, (calls.get(key) ?? 0) + 1)
    return Response.json({ items: [], page, size: 10, totalItems: 0, totalPages: 0 })
  })

  const firstPage = renderHook(
    () => useBeerEntriesPageQuery({ competitionId: "competition-1", page: 0, size: 10, search: "", direction: "asc" }),
    { wrapper },
  )
  const secondPage = renderHook(
    () =>
      useBeerEntriesPageQuery({ competitionId: "competition-1", page: 1, size: 10, search: "ale", direction: "desc" }),
    { wrapper },
  )
  const otherCompetition = renderHook(
    () => useBeerEntriesPageQuery({ competitionId: "competition-2", page: 0, size: 10, search: "", direction: "asc" }),
    { wrapper },
  )
  await waitFor(() => expect(firstPage.result.current.data?.page).toBe(0))
  await waitFor(() => expect(secondPage.result.current.data?.page).toBe(1))
  await waitFor(() => expect(otherCompetition.result.current.data?.page).toBe(0))

  await invalidateBeerEntries(queryClient, "competition-1")
  await waitFor(() => expect(calls.get("competition-1:0")).toBe(2))
  await waitFor(() => expect(calls.get("competition-1:1")).toBe(2))
  expect(calls.get("competition-2:0")).toBe(1)
  expect(beerEntryKeys.competition("competition-1")).not.toEqual(beerEntryKeys.competition("competition-2"))
  firstPage.unmount()
  secondPage.unmount()
  otherCompetition.unmount()
})

test("own-entry queries stay disabled until a brewer has a selected competition", async () => {
  const calls = new Map()
  vi.stubGlobal("fetch", async (request: Request) => {
    const competitionId = new URL(request.url).pathname.split("/")[4]
    calls.set(competitionId, (calls.get(competitionId) ?? 0) + 1)
    return Response.json([{ id: "entry-" + competitionId }])
  })

  const disabled = renderHook(() => useBeerEntriesQuery("", false), { wrapper })
  const first = renderHook(() => useBeerEntriesQuery("competition-1"), { wrapper })
  const second = renderHook(() => useBeerEntriesQuery("competition-2"), { wrapper })
  expect(disabled.result.current.fetchStatus).toBe("idle")
  await waitFor(() => expect(first.result.current.data?.[0].id).toBe("entry-competition-1"))
  await waitFor(() => expect(second.result.current.data?.[0].id).toBe("entry-competition-2"))

  await invalidateBeerEntries(queryClient, "competition-1")
  await waitFor(() => expect(calls.get("competition-1")).toBe(2))
  expect(calls.get("competition-2")).toBe(1)
  expect(calls.get("")).toBeUndefined()
  disabled.unmount()
  first.unmount()
  second.unmount()
})
