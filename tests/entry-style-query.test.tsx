import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import {
  entryStyleFieldKeys,
  entryStyleKeys,
  useEntryStyleFieldsQuery,
  useEntryStylesQuery,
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

test("entry style options are fetched and cached separately for each competition", async () => {
  const requestedCompetitions: string[] = []
  vi.stubGlobal("fetch", async (request: Request) => {
    const path = new URL(request.url).pathname
    const competitionId = path.split("/")[4]
    requestedCompetitions.push(competitionId)
    return new Response(
      JSON.stringify([
        {
          styleId: "style-1",
          versionId: "version-1",
          guidelineName: "Guideline",
          versionLabel: "2026",
          categoryNumber: 1,
          categoryName: competitionId,
          code: "1A",
          name: "Pale Ale",
          beverageType: "BEER",
        },
      ]),
      { headers: { "content-type": "application/json" } },
    )
  })

  const firstCompetition = renderHook(() => useEntryStylesQuery("competition-1"), { wrapper })
  const secondCompetition = renderHook(() => useEntryStylesQuery("competition-2"), { wrapper })
  await waitFor(() => expect(firstCompetition.result.current.data?.[0].categoryName).toBe("competition-1"))
  await waitFor(() => expect(secondCompetition.result.current.data?.[0].categoryName).toBe("competition-2"))

  expect(requestedCompetitions.sort()).toEqual(["competition-1", "competition-2"])
  expect(entryStyleKeys.list("competition-1")).not.toEqual(entryStyleKeys.list("competition-2"))
  firstCompetition.unmount()
  secondCompetition.unmount()
})

test("custom style fields wait for a selected style and include entry identity in the query", async () => {
  const requests: URL[] = []
  const fetchMock = vi.fn(async (request: Request) => {
    const url = new URL(request.url)
    requests.push(url)
    return new Response(JSON.stringify({ fields: [], baseStyles: [] }), {
      headers: { "content-type": "application/json" },
    })
  })
  vi.stubGlobal("fetch", fetchMock)

  type EntryStylePath = NonNullable<Parameters<typeof useEntryStyleFieldsQuery>[0]>
  const query = renderHook(({ path }: { path: EntryStylePath | undefined }) => useEntryStyleFieldsQuery(path), {
    initialProps: { path: undefined as EntryStylePath | undefined },
    wrapper,
  })
  expect(query.result.current.fetchStatus).toBe("idle")
  expect(fetchMock).not.toHaveBeenCalled()

  const firstPath = { competitionId: "competition-1", styleId: "style-1", entryId: "entry-1" }
  query.rerender({ path: firstPath })
  await waitFor(() => expect(query.result.current.data).toEqual({ fields: [], baseStyles: [] }))
  query.rerender({ path: { ...firstPath, styleId: "style-2", entryId: "entry-2" } })
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))

  expect(requests[0].pathname).toContain("/style-1/fields")
  expect(requests[0].searchParams.get("entryId")).toBe("entry-1")
  expect(requests[1].pathname).toContain("/style-2/fields")
  expect(requests[1].searchParams.get("entryId")).toBe("entry-2")
  expect(entryStyleFieldKeys.detail(firstPath)).not.toEqual(
    entryStyleFieldKeys.detail({ ...firstPath, entryId: "entry-2" }),
  )
  query.unmount()
})
