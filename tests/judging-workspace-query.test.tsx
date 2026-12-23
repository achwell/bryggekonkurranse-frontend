import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import {
  invalidateJudgingWorkspace,
  judgingWorkspaceKeys,
  useJudgingWorkspaceQuery,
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

test("judging workspace refresh invalidation is scoped to the changed competition", async () => {
  const calls = new Map<string, number>()
  vi.stubGlobal("fetch", async (request: Request) => {
    const competitionId = new URL(request.url).pathname.split("/")[4]
    calls.set(competitionId, (calls.get(competitionId) ?? 0) + 1)
    return new Response(
      JSON.stringify({ entries: [], judges: [], sites: [], rounds: [], historicalSites: [], panels: [] }),
      { headers: { "content-type": "application/json" } },
    )
  })

  const first = renderHook(() => useJudgingWorkspaceQuery("competition-1"), { wrapper })
  const second = renderHook(() => useJudgingWorkspaceQuery("competition-2"), { wrapper })
  await waitFor(() => expect(first.result.current.data?.judges).toEqual([]))
  await waitFor(() => expect(second.result.current.data?.judges).toEqual([]))

  await invalidateJudgingWorkspace(queryClient, "competition-1")
  await waitFor(() => expect(calls.get("competition-1")).toBe(2))
  expect(calls.get("competition-2")).toBe(1)
  expect(judgingWorkspaceKeys.detail("competition-1")).not.toEqual(judgingWorkspaceKeys.detail("competition-2"))
  first.unmount()
  second.unmount()
})
