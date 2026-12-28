import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import {
  competitionPageKeys,
  invalidateCompetitionPages,
  useCompetitionsPageQuery,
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

test("competition list filters have distinct keys and mutation invalidation refreshes every active list", async () => {
  const calls = new Map<string, number>()
  const fetchMock = vi.fn(async (request) => {
    const url = new URL(request.url)
    const key =
      url.searchParams.get("organizationId") + ":" + url.searchParams.get("page") + ":" + url.searchParams.get("search")
    calls.set(key, (calls.get(key) ?? 0) + 1)
    const page = Number(url.searchParams.get("page"))
    return Response.json({ items: [], page, size: 10, totalItems: 0, totalPages: 0 })
  })
  vi.stubGlobal("fetch", fetchMock)

  const first = renderHook(
    () =>
      useCompetitionsPageQuery({
        organizationId: "org-1",
        page: 0,
        size: 10,
        archived: false,
        search: "",
        sort: "name",
        direction: "asc",
      }),
    { wrapper },
  )
  const second = renderHook(
    () =>
      useCompetitionsPageQuery({
        organizationId: "org-1",
        page: 1,
        size: 10,
        archived: true,
        search: "lager",
        sort: "date",
        direction: "desc",
      }),
    { wrapper },
  )
  const third = renderHook(
    () =>
      useCompetitionsPageQuery({
        organizationId: "org-2",
        page: 0,
        size: 25,
        archived: false,
        search: "",
        sort: "name",
        direction: "asc",
      }),
    { wrapper },
  )
  await waitFor(() => expect(first.result.current.data?.page).toBe(0))
  await waitFor(() => expect(second.result.current.data?.page).toBe(1))
  await waitFor(() => expect(third.result.current.data?.page).toBe(0))

  await invalidateCompetitionPages(queryClient)
  await waitFor(() => expect(calls.get("org-1:0:")).toBe(2))
  await waitFor(() => expect(calls.get("org-1:1:lager")).toBe(2))
  await waitFor(() => expect(calls.get("org-2:0:")).toBe(2))
  expect(
    competitionPageKeys.page({
      organizationId: "org-1",
      page: 0,
      archived: false,
      search: "",
      sort: "name",
      direction: "asc",
    }),
  ).not.toEqual(
    competitionPageKeys.page({
      organizationId: "org-1",
      page: 1,
      archived: false,
      search: "",
      sort: "name",
      direction: "asc",
    }),
  )
  first.unmount()
  second.unmount()
  third.unmount()
})

test("keeps previous page data available while a filtered competition page is delayed", async () => {
  let finishFilteredPage: ((response: Response) => void) | undefined
  const fetchMock = vi.fn(async (request: Request) => {
    const search = new URL(request.url).searchParams.get("search") ?? ""
    if (search === "lager") {
      return new Promise<Response>((resolve) => {
        finishFilteredPage = resolve
      })
    }
    return Response.json({
      items: [{ id: "old-result", name: "Gammelt resultat", status: "PLANNING", styleVersions: [] }],
      page: 0,
      size: 10,
      totalItems: 1,
      totalPages: 1,
    })
  })
  vi.stubGlobal("fetch", fetchMock)

  const query = renderHook(
    ({ search }: { search: string }) =>
      useCompetitionsPageQuery({
        organizationId: "org-1",
        page: 0,
        size: 10,
        archived: false,
        search,
        sort: "name",
        direction: "asc",
      }),
    { initialProps: { search: "" }, wrapper },
  )
  await waitFor(() => expect(query.result.current.data?.items[0]?.id).toBe("old-result"))

  query.rerender({ search: "lager" })
  await waitFor(() => expect(query.result.current.isFetching).toBe(true))
  expect(query.result.current.data?.items[0]?.id).toBe("old-result")
  expect(query.result.current.isPlaceholderData).toBe(true)

  finishFilteredPage?.(Response.json({ items: [], page: 0, size: 10, totalItems: 0, totalPages: 0 }))
  await waitFor(() => expect(query.result.current.data?.totalItems).toBe(0))
  query.unmount()
})
