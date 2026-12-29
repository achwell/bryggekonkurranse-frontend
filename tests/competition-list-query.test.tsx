import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { client } from "../src/api/generated/client.gen"
import { competitionListKeys, useCompetitionsQuery } from "../src/features/competitions/competitionsApi"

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

test("competition lists are scoped to the selected organization", async () => {
  const requestedOrganizations: string[] = []
  const fetchMock = vi.fn(async (request) => {
    const url = new URL(request.url)
    const organizationId = url.searchParams.get("organizationId") ?? "all"
    requestedOrganizations.push(organizationId)
    return new Response(
      JSON.stringify({ items: [{ id: organizationId, name: organizationId, status: "PLANNING", styleVersions: [] }], page: 0, size: 100, totalItems: 1, totalPages: 1 }),
      {
        headers: { "content-type": "application/json" },
      },
    )
  })
  vi.stubGlobal("fetch", fetchMock)
  client.setConfig({ fetch: fetchMock })

  const firstOrganization = renderHook(() => useCompetitionsQuery("organization-1"), { wrapper })
  const secondOrganization = renderHook(() => useCompetitionsQuery("organization-2"), { wrapper })
  await waitFor(() => expect(firstOrganization.result.current.isSuccess).toBe(true))
  expect(firstOrganization.result.current.data?.[0].id).toBe("organization-1")
  await waitFor(() => expect(secondOrganization.result.current.data?.[0].id).toBe("organization-2"))

  expect(requestedOrganizations.sort()).toEqual(["organization-1", "organization-2"])
  expect(competitionListKeys.organization("organization-1")).not.toEqual(
    competitionListKeys.organization("organization-2"),
  )
  firstOrganization.unmount()
  secondOrganization.unmount()
})

test("disabled competition lists do not make a request", () => {
  const fetchMock = vi.fn()
  vi.stubGlobal("fetch", fetchMock)
  client.setConfig({ fetch: fetchMock })
  const query = renderHook(() => useCompetitionsQuery("organization-1", false), { wrapper })

  expect(query.result.current.fetchStatus).toBe("idle")
  expect(fetchMock).not.toHaveBeenCalled()
  query.unmount()
})
