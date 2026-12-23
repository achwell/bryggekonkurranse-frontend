import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { client } from "../src/api/generated/client.gen"
import {
  competitionRoundResultsKeys,
  invalidateCompetitionResults,
  useCompetitionRoundResultsPageQuery,
} from "../src/features/results/resultsApi"

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
)

beforeEach(() => {
  queryClient.clear()
  vi.unstubAllGlobals()
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  client.setConfig({ fetch: globalThis.fetch })
})

const params = (competitionId: string, roundId = "round-1") => ({
  competitionId,
  roundId,
  page: 0,
  size: 10,
  search: "",
  sort: "rank",
  direction: "asc" as const,
})

test("round result pages are scoped by competition and round and refetch after ranking changes", async () => {
  const requests: URL[] = []
  const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input.toString())
    requests.push(url)
    return new Response(JSON.stringify({ items: [], page: 0, size: 10, totalItems: 0, totalPages: 0 }), {
      headers: { "content-type": "application/json" },
    })
  })
  vi.stubGlobal("fetch", fetchMock)
  client.setConfig({ fetch: fetchMock })

  const firstRound = renderHook(() => useCompetitionRoundResultsPageQuery(params("competition-1")), { wrapper })
  const anotherRound = renderHook(() => useCompetitionRoundResultsPageQuery(params("competition-1", "round-2")), {
    wrapper,
  })
  const anotherCompetition = renderHook(() => useCompetitionRoundResultsPageQuery(params("competition-2")), { wrapper })
  await waitFor(() => expect(firstRound.result.current.isSuccess).toBe(true))
  await waitFor(() => expect(anotherRound.result.current.isSuccess).toBe(true))
  await waitFor(() => expect(anotherCompetition.result.current.isSuccess).toBe(true))

  expect(requests.map(({ pathname }) => pathname).sort()).toEqual([
    "/api/v1/competitions/competition-1/results/rounds/round-1/page",
    "/api/v1/competitions/competition-1/results/rounds/round-2/page",
    "/api/v1/competitions/competition-2/results/rounds/round-1/page",
  ])
  expect(competitionRoundResultsKeys.page(params("competition-1"))).not.toEqual(
    competitionRoundResultsKeys.page(params("competition-2")),
  )

  await invalidateCompetitionResults(queryClient, "competition-1")
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(5))
  firstRound.unmount()
  anotherRound.unmount()
  anotherCompetition.unmount()
})

test("inactive flight result pages do not fetch", () => {
  const fetchMock = vi.fn()
  vi.stubGlobal("fetch", fetchMock)
  client.setConfig({ fetch: fetchMock })
  const query = renderHook(() => useCompetitionRoundResultsPageQuery(params("competition-1"), false), { wrapper })

  expect(query.result.current.fetchStatus).toBe("idle")
  expect(fetchMock).not.toHaveBeenCalled()
  query.unmount()
})
