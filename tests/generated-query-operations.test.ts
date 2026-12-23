import { afterEach, expect, it, vi } from "vitest"

import { listJudgeAssignmentsPage, listMyJudgeAssignments, listUsersPage } from "../src/api/client"

afterEach(() => vi.unstubAllGlobals())

it("uses the generated users page operation with typed filters", async () => {
  let requestUrl: URL | undefined
  vi.stubGlobal("fetch", async (request: Request) => {
    requestUrl = new URL(request.url)
    return Response.json({ items: [], page: 2, size: 25, totalItems: 0, totalPages: 0 })
  })

  const { data } = await listUsersPage({
    query: { page: 2, size: 25, search: "Ada", roles: "JUDGE", sort: "email", direction: "desc" },
    throwOnError: true,
  })
  expect(requestUrl?.pathname).toBe("/api/v1/admin/users/page")
  expect(Object.fromEntries(requestUrl?.searchParams ?? [])).toEqual({
    page: "2",
    size: "25",
    search: "Ada",
    roles: "JUDGE",
    sort: "email",
    direction: "desc",
  })
  expect(data.page).toBe(2)
})

it("uses the generated judge assignment page operation with typed pagination", async () => {
  let requestUrl: URL | undefined
  vi.stubGlobal("fetch", async (request: Request) => {
    requestUrl = new URL(request.url)
    return Response.json({ items: [], page: 1, size: 10, totalItems: 0, totalPages: 0 })
  })

  const { data } = await listJudgeAssignmentsPage({
    path: { competitionId: "competition-1" },
    query: { page: 1, size: 10, sort: "name", direction: "asc", search: "Ada" },
    throwOnError: true,
  })
  expect(requestUrl?.pathname).toBe("/api/v1/competitions/competition-1/judge-assignments/page")
  expect(requestUrl?.searchParams.get("search")).toBe("Ada")
  expect(requestUrl?.searchParams.get("page")).toBe("1")
  expect(data.items).toEqual([])
})

it("uses the generated current-judge assignments operation and returns string IDs", async () => {
  vi.stubGlobal("fetch", async () => Response.json(["competition-1", "competition-2"]))
  const { data } = await listMyJudgeAssignments({ throwOnError: true })
  expect(data).toEqual(["competition-1", "competition-2"])
})
