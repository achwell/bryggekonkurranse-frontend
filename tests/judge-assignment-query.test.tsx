import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import {
  judgeAssignmentCompetitionIdsKey,
  useJudgeAssignmentCompetitionIdsQuery,
} from "../src/features/competitions/competitionsApi"

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
)

beforeEach(() => {
  queryClient.clear()
  vi.unstubAllGlobals()
})

afterEach(cleanup)

test("judge assignment ids stay disabled until the judge mobile view is opened", async () => {
  const fetchMock = vi.fn(
    async (request: Request) =>
      new Response(JSON.stringify(["competition-1", "competition-2"]), {
        headers: { "content-type": "application/json" },
      }),
  )
  vi.stubGlobal("fetch", fetchMock)

  const { result, rerender } = renderHook(({ enabled }) => useJudgeAssignmentCompetitionIdsQuery(enabled), {
    initialProps: { enabled: false },
    wrapper,
  })
  expect(result.current.fetchStatus).toBe("idle")
  expect(fetchMock).not.toHaveBeenCalled()

  rerender({ enabled: true })
  await waitFor(() => expect(result.current.data).toEqual(["competition-1", "competition-2"]))
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(fetchMock.mock.calls[0][0].url).toContain("/api/v1/competitions/my-judge-assignments")
})

test("judge assignment ids use a stable key and refetch after invalidation", async () => {
  let calls = 0
  vi.stubGlobal("fetch", async () => {
    calls += 1
    return new Response(JSON.stringify(["competition-" + calls]), {
      headers: { "content-type": "application/json" },
    })
  })

  const { result } = renderHook(() => useJudgeAssignmentCompetitionIdsQuery(), { wrapper })
  await waitFor(() => expect(result.current.data).toEqual(["competition-1"]))
  await queryClient.invalidateQueries({ queryKey: judgeAssignmentCompetitionIdsKey })
  await waitFor(() => expect(result.current.data).toEqual(["competition-2"]))
  expect(calls).toBe(2)
})
