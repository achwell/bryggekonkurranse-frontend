import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import {
  competitionResultPageKeys,
  invalidateCompetitionResults,
  useCompetitionResultsPageQuery,
} from "../src/features/results/resultsApi"

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
)

beforeEach(() => {
  queryClient.clear()
  vi.unstubAllGlobals()
})

afterEach(cleanup)

test("published result pages use separate keys and refresh together for the changed competition", async () => {
  const calls = new Map<string, number>()
  vi.stubGlobal("fetch", async (request: Request) => {
    const url = new URL(request.url)
    const competitionId = url.pathname.split("/")[4]
    const page = Number(url.searchParams.get("page"))
    const key = competitionId + ":" + page
    calls.set(key, (calls.get(key) ?? 0) + 1)
    return Response.json({ items: [], page, size: 25, totalItems: 0, totalPages: 0 })
  })

  const firstPage = renderHook(
    () =>
      useCompetitionResultsPageQuery({
        competitionId: "competition-1",
        page: 0,
        size: 25,
        search: "",
        sort: "rank",
        direction: "asc",
      }),
    { wrapper },
  )
  const secondPage = renderHook(
    () =>
      useCompetitionResultsPageQuery({
        competitionId: "competition-1",
        page: 1,
        size: 25,
        search: "ale",
        sort: "name",
        direction: "desc",
      }),
    { wrapper },
  )
  const otherCompetition = renderHook(
    () =>
      useCompetitionResultsPageQuery({
        competitionId: "competition-2",
        page: 0,
        size: 25,
        search: "",
        sort: "rank",
        direction: "asc",
      }),
    { wrapper },
  )
  await waitFor(() => expect(firstPage.result.current.data?.page).toBe(0))
  await waitFor(() => expect(secondPage.result.current.data?.page).toBe(1))
  await waitFor(() => expect(otherCompetition.result.current.data?.page).toBe(0))

  await invalidateCompetitionResults(queryClient, "competition-1")
  await waitFor(() => expect(calls.get("competition-1:0")).toBe(2))
  await waitFor(() => expect(calls.get("competition-1:1")).toBe(2))
  expect(calls.get("competition-2:0")).toBe(1)
  expect(competitionResultPageKeys.competition("competition-1")).not.toEqual(
    competitionResultPageKeys.competition("competition-2"),
  )
  firstPage.unmount()
  secondPage.unmount()
  otherCompetition.unmount()
})
