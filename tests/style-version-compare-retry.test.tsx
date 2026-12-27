import { readFile } from "node:fs/promises"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router"
import { afterEach, expect, test, vi } from "vitest"

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"
import type { StyleGuidelineDetails } from "../src/types"

installMessages("nb", JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown)
setLanguage("nb")
const { CompareStyleVersions } = await import("../src/features/style-guidelines/CompareStyleVersions")

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test("retries only the failed style version request after a 503", async () => {
  let resolveRetry!: (response: Response) => void
  const retryResponse = new Promise<Response>((resolve) => {
    resolveRetry = resolve
  })
  const requests = new Map<string, number>()
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const path = new URL(request.url).pathname
    const versionId = path.split("/").at(-1) ?? ""
    requests.set(versionId, (requests.get(versionId) ?? 0) + 1)

    if (versionId === "version-1") {
      if (requests.get(versionId) === 1) return Response.json({ message: "Temporary failure" }, { status: 503 })
      return retryResponse
    }
    if (versionId === "version-2") {
      return Response.json({ id: "version-2", label: "2027", categories: [] })
    }
    throw new Error(`Unexpected request: ${request.method} ${path}`)
  })

  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const user = userEvent.setup()
  const guideline = {
    id: "guideline-1",
    name: "Testsamling",
    beverageType: "BEER",
    isDefault: false,
    versions: [
      { id: "version-1", label: "2026", isDefault: false, hasOriginalSource: false },
      { id: "version-2", label: "2027", isDefault: true, hasOriginalSource: false },
    ],
  } as StyleGuidelineDetails

  render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <CompareStyleVersions guideline={guideline} selectedVersionId="version-2" />
      </QueryClientProvider>
    </MemoryRouter>,
  )

  await user.click(screen.getByText("Sammenlign versjoner"))
  const retryButton = (await screen.findByRole("button", { name: "Prøv igjen" })) as HTMLButtonElement
  expect(requests.get("version-1")).toBe(1)
  expect(requests.get("version-2")).toBe(1)

  await user.click(retryButton)
  await waitFor(() => expect(requests.get("version-1")).toBe(2))
  expect(requests.get("version-2")).toBe(1)

  resolveRetry(Response.json({ id: "version-1", label: "2026", categories: [] }))
  expect(await screen.findByText("Ingen endringer i kategorier eller stiler.")).toBeTruthy()
  expect(requests.get("version-1")).toBe(2)
  expect(requests.get("version-2")).toBe(1)
})

test("retries both failed style version requests and waits for both results", async () => {
  let resolveVersion1!: (response: Response) => void
  let resolveVersion2!: (response: Response) => void
  const version1Retry = new Promise<Response>((resolve) => {
    resolveVersion1 = resolve
  })
  const version2Retry = new Promise<Response>((resolve) => {
    resolveVersion2 = resolve
  })
  const requests = new Map<string, number>()
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const path = new URL(request.url).pathname
    const versionId = path.split("/").at(-1) ?? ""
    requests.set(versionId, (requests.get(versionId) ?? 0) + 1)

    if (requests.get(versionId) === 1) return Response.json({ message: "Temporary failure" }, { status: 503 })
    if (versionId === "version-1") return version1Retry
    if (versionId === "version-2") return version2Retry
    throw new Error(`Unexpected request: ${request.method} ${path}`)
  })

  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const user = userEvent.setup()
  const guideline = {
    id: "guideline-1",
    name: "Testsamling",
    beverageType: "BEER",
    isDefault: false,
    versions: [
      { id: "version-1", label: "2026", isDefault: false, hasOriginalSource: false },
      { id: "version-2", label: "2027", isDefault: true, hasOriginalSource: false },
    ],
  } as StyleGuidelineDetails

  render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <CompareStyleVersions guideline={guideline} selectedVersionId="version-2" />
      </QueryClientProvider>
    </MemoryRouter>,
  )

  await user.click(screen.getByText("Sammenlign versjoner"))
  const retryButton = (await screen.findByRole("button", { name: "Prøv igjen" })) as HTMLButtonElement
  expect(requests.get("version-1")).toBe(1)
  expect(requests.get("version-2")).toBe(1)

  await user.click(retryButton)
  await waitFor(() => {
    expect(requests.get("version-1")).toBe(2)
    expect(requests.get("version-2")).toBe(2)
  })
  expect(retryButton.disabled).toBe(true)

  resolveVersion1(Response.json({ id: "version-1", label: "2026", categories: [] }))
  await waitFor(() => expect(requests.get("version-2")).toBe(2))
  expect(screen.queryByText("Ingen endringer i kategorier eller stiler.")).toBeNull()

  resolveVersion2(Response.json({ id: "version-2", label: "2027", categories: [] }))
  expect(await screen.findByText("Ingen endringer i kategorier eller stiler.")).toBeTruthy()
  expect(requests.get("version-1")).toBe(2)
  expect(requests.get("version-2")).toBe(2)
})
