import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { competitionOrganizerKeys, useCompetitionOrganizersQuery } from "../src/features/competitions/competitionsApi"

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
)

beforeEach(() => {
  queryClient.clear()
  vi.unstubAllGlobals()
})

afterEach(cleanup)

test("organizer data is keyed by competition and is fetched again when its dialog is reopened", async () => {
  const calls = new Map<string, number>()
  vi.stubGlobal("fetch", async (request: Request) => {
    const url = new URL(request.url)
    const competitionId = url.pathname.split("/").at(-2)
    if (!competitionId) throw new Error("Competition id is missing from request URL")
    calls.set(competitionId, (calls.get(competitionId) ?? 0) + 1)
    return new Response(
      JSON.stringify({
        candidates: [{ id: "organizer-1", name: competitionId, active: true }],
        selectedIds: [],
      }),
      { headers: { "content-type": "application/json" } },
    )
  })

  const firstDialog = renderHook(() => useCompetitionOrganizersQuery("competition-1"), { wrapper })
  const otherDialog = renderHook(() => useCompetitionOrganizersQuery("competition-2"), { wrapper })
  await waitFor(() => expect(firstDialog.result.current.data?.candidates[0].name).toBe("competition-1"))
  await waitFor(() => expect(otherDialog.result.current.data?.candidates[0].name).toBe("competition-2"))
  expect(calls.get("competition-1")).toBe(1)
  expect(calls.get("competition-2")).toBe(1)
  expect(competitionOrganizerKeys.detail("competition-1")).not.toEqual(competitionOrganizerKeys.detail("competition-2"))

  firstDialog.unmount()
  await waitFor(() =>
    expect(queryClient.getQueryData(competitionOrganizerKeys.detail("competition-1"))).toBeUndefined(),
  )
  const reopenedDialog = renderHook(() => useCompetitionOrganizersQuery("competition-1"), { wrapper })
  await waitFor(() => expect(reopenedDialog.result.current.data?.candidates[0].name).toBe("competition-1"))
  expect(calls.get("competition-1")).toBe(2)
  otherDialog.unmount()
  reopenedDialog.unmount()
})
