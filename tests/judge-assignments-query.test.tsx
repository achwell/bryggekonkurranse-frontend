import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import {
  invalidateJudgeAssignments,
  judgeAssignmentKeys,
  useJudgeAssignmentsPageQuery,
} from "../src/features/judging/judgingApi"

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
)

beforeEach(() => {
  queryClient.clear()
  vi.unstubAllGlobals()
})

afterEach(cleanup)

test("assignment page invalidation refreshes all pages for one competition only", async () => {
  const calls = new Map<string, number>()
  vi.stubGlobal("fetch", async (request: Request) => {
    const url = new URL(request.url)
    const competitionId = url.pathname.split("/")[4]
    const page = Number(url.searchParams.get("page"))
    const key = competitionId + ":" + page
    calls.set(key, (calls.get(key) ?? 0) + 1)
    return Response.json({ items: [], page, size: 10, totalItems: 0, totalPages: 0 })
  })

  const firstPage = renderHook(
    () =>
      useJudgeAssignmentsPageQuery({ competitionId: "competition-1", page: 0, size: 10, search: "", direction: "asc" }),
    { wrapper },
  )
  const secondPage = renderHook(
    () =>
      useJudgeAssignmentsPageQuery({ competitionId: "competition-1", page: 1, size: 10, search: "", direction: "asc" }),
    { wrapper },
  )
  const otherCompetition = renderHook(
    () =>
      useJudgeAssignmentsPageQuery({ competitionId: "competition-2", page: 0, size: 10, search: "", direction: "asc" }),
    { wrapper },
  )
  await waitFor(() => expect(firstPage.result.current.data?.page).toBe(0))
  await waitFor(() => expect(secondPage.result.current.data?.page).toBe(1))
  await waitFor(() => expect(otherCompetition.result.current.data?.page).toBe(0))

  await invalidateJudgeAssignments(queryClient, "competition-1")
  await waitFor(() => expect(calls.get("competition-1:0")).toBe(2))
  await waitFor(() => expect(calls.get("competition-1:1")).toBe(2))
  expect(calls.get("competition-2:0")).toBe(1)
  expect(judgeAssignmentKeys.competition("competition-1")).not.toEqual(judgeAssignmentKeys.competition("competition-2"))
  firstPage.unmount()
  secondPage.unmount()
  otherCompetition.unmount()
})

test("assignment pages use distinct cache keys for search and sort direction", async () => {
  const requests: URL[] = []
  vi.stubGlobal("fetch", async (request: Request) => {
    const url = new URL(request.url)
    requests.push(url)
    return Response.json({ items: [], page: 0, size: 10, totalItems: 0, totalPages: 0 })
  })

  const base = { competitionId: "competition-1", page: 0, size: 10, search: "", direction: "asc" as const }
  const defaultPage = renderHook(() => useJudgeAssignmentsPageQuery(base), { wrapper })
  const filteredPage = renderHook(() => useJudgeAssignmentsPageQuery({ ...base, search: "Ada", direction: "desc" }), {
    wrapper,
  })
  await waitFor(() => expect(defaultPage.result.current.isSuccess).toBe(true))
  await waitFor(() => expect(filteredPage.result.current.isSuccess).toBe(true))

  expect(requests).toHaveLength(2)
  expect(requests.map((url) => [url.searchParams.get("search"), url.searchParams.get("direction")])).toEqual([
    ["", "asc"],
    ["Ada", "desc"],
  ])
  expect(judgeAssignmentKeys.page(base)).not.toEqual(
    judgeAssignmentKeys.page({ ...base, search: "Ada", direction: "desc" }),
  )
  defaultPage.unmount()
  filteredPage.unmount()
})
