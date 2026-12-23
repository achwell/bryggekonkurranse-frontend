import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import {
  competitionResultsKeys,
  competitionResultsPreviewKeys,
  invalidateCompetitionResults,
  useCompetitionResultsQuery,
  useCompetitionResultsPreviewQuery,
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

test("results preview stays disabled without publish access and invalidates by competition", async () => {
  const calls = new Map<string, number>()
  vi.stubGlobal("fetch", async (request: Request) => {
    const url = new URL(request.url)
    const competitionId = url.pathname.split("/")[4]
    const kind = url.pathname.endsWith("/preview") ? "preview" : "published"
    const key = competitionId + ":" + kind
    calls.set(key, (calls.get(key) ?? 0) + 1)
    return kind === "preview"
      ? Response.json({ results: [], unscoredEntries: 0, pendingReviews: 0, rounds: [] })
      : Response.json({ publishedAt: null, results: [], unscoredEntries: 0 })
  })

  const disabled = renderHook(() => useCompetitionResultsPreviewQuery("competition-3", false), { wrapper })
  const first = renderHook(() => useCompetitionResultsPreviewQuery("competition-1"), { wrapper })
  const second = renderHook(() => useCompetitionResultsPreviewQuery("competition-2"), { wrapper })
  const firstPublished = renderHook(() => useCompetitionResultsQuery("competition-1"), { wrapper })
  const secondPublished = renderHook(() => useCompetitionResultsQuery("competition-2"), { wrapper })
  expect(disabled.result.current.fetchStatus).toBe("idle")
  await waitFor(() => expect(first.result.current.data?.results).toEqual([]))
  await waitFor(() => expect(second.result.current.data?.results).toEqual([]))
  await waitFor(() => expect(firstPublished.result.current.data?.publishedAt).toBeNull())
  await waitFor(() => expect(secondPublished.result.current.data?.publishedAt).toBeNull())

  await invalidateCompetitionResults(queryClient, "competition-1")
  await waitFor(() => expect(calls.get("competition-1:preview")).toBe(2))
  await waitFor(() => expect(calls.get("competition-1:published")).toBe(2))
  expect(calls.get("competition-2:preview")).toBe(1)
  expect(calls.get("competition-2:published")).toBe(1)
  expect(calls.get("competition-3:preview")).toBeUndefined()
  expect(competitionResultsKeys.detail("competition-1")).not.toEqual(competitionResultsKeys.detail("competition-2"))
  expect(competitionResultsPreviewKeys.detail("competition-1")).not.toEqual(
    competitionResultsPreviewKeys.detail("competition-2"),
  )
  disabled.unmount()
  first.unmount()
  second.unmount()
  firstPublished.unmount()
  secondPublished.unmount()
})
