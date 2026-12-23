import { QueryClientProvider } from "@tanstack/react-query"
import { cleanup, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { queryClient } from "../src/app/queryClient"
import { invalidateStyleVersion } from "../src/features/style-guidelines/queryInvalidation"
import {
  styleGuidelineKeys,
  useStyleGuidelinesQuery,
  useStyleVersionQuery,
} from "../src/features/style-guidelines/styleGuidelinesApi"

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
)

beforeEach(() => {
  queryClient.clear()
  vi.unstubAllGlobals()
})

afterEach(cleanup)

test("style guideline data is reused after remount while cached", async () => {
  let calls = 0
  vi.stubGlobal("fetch", async () => {
    calls += 1
    return new Response(JSON.stringify([{ id: "guideline-1", name: "Guide" }]), {
      headers: { "content-type": "application/json" },
    })
  })

  const first = renderHook(() => useStyleGuidelinesQuery(), { wrapper })
  await waitFor(() => expect(first.result.current.data?.[0].id).toBe("guideline-1"))
  first.unmount()
  expect(queryClient.getQueryData(styleGuidelineKeys.lists())).toBeDefined()

  const second = renderHook(() => useStyleGuidelinesQuery(), { wrapper })
  expect(second.result.current.data?.[0].id).toBe("guideline-1")
  await waitFor(() => expect(calls).toBeGreaterThanOrEqual(1))
  second.unmount()
})

test("fresh style guideline data does not refetch on remount", async () => {
  let calls = 0
  vi.stubGlobal("fetch", async () => {
    calls += 1
    return new Response(JSON.stringify([{ id: "guideline-1", name: "Guide" }]), {
      headers: { "content-type": "application/json" },
    })
  })

  const first = renderHook(() => useStyleGuidelinesQuery(), { wrapper })
  await waitFor(() => expect(first.result.current.data?.[0].id).toBe("guideline-1"))
  first.unmount()
  const second = renderHook(() => useStyleGuidelinesQuery(), { wrapper })
  expect(second.result.current.data?.[0].id).toBe("guideline-1")
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(calls).toBe(1)
  second.unmount()
})

test("style guideline list refetches after collection invalidation", async () => {
  let calls = 0
  vi.stubGlobal("fetch", async () => {
    calls += 1
    return new Response(JSON.stringify([{ id: `guideline-${calls}`, name: "Guide" }]), {
      headers: { "content-type": "application/json" },
    })
  })

  const { result } = renderHook(() => useStyleGuidelinesQuery(), { wrapper })
  await waitFor(() => expect(result.current.data?.[0].id).toBe("guideline-1"))
  await queryClient.invalidateQueries({ queryKey: styleGuidelineKeys.all })
  await waitFor(() => expect(result.current.data?.[0].id).toBe("guideline-2"))
  expect(calls).toBe(2)
})

test("style guideline query exposes errors and retries successfully when requested", async () => {
  let calls = 0
  vi.stubGlobal("fetch", async () => {
    calls += 1
    if (calls === 1) return new Response("failed", { status: 400 })
    return new Response(JSON.stringify([{ id: "guideline-1", name: "Guide" }]), {
      headers: { "content-type": "application/json" },
    })
  })

  const { result } = renderHook(() => useStyleGuidelinesQuery(), { wrapper })
  await waitFor(() => expect(result.current.isError).toBe(true))
  await result.current.refetch()
  await waitFor(() => expect(result.current.data?.[0].id).toBe("guideline-1"))
  expect(calls).toBe(2)
})

test("version invalidation refreshes only the matching version query", async () => {
  const calls = new Map<string, number>()
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const request = input instanceof Request ? input : new Request(input)
    const url = new URL(request.url)
    const versionId = url.pathname.split("/").at(-1)
    if (!versionId) throw new Error("Missing version ID in request path")
    calls.set(versionId, (calls.get(versionId) ?? 0) + 1)
    return new Response(JSON.stringify({ id: versionId, label: versionId, categories: [] }), {
      headers: { "content-type": "application/json", ETag: `etag-${versionId}` },
    })
  })

  const first = renderHook(() => useStyleVersionQuery({ guidelineId: "g1", versionId: "v1" }), { wrapper })
  const second = renderHook(() => useStyleVersionQuery({ guidelineId: "g1", versionId: "v2" }), { wrapper })
  await waitFor(() => expect(first.result.current.data?.version.id).toBe("v1"))
  await waitFor(() => expect(second.result.current.data?.version.id).toBe("v2"))

  await invalidateStyleVersion(queryClient, "v1")
  await waitFor(() => expect(calls.get("v1")).toBe(2))
  expect(calls.get("v2")).toBe(1)
  first.unmount()
  second.unmount()
})
