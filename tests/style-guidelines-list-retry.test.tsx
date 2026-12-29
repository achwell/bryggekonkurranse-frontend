import { readFile } from "node:fs/promises"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router"
import { afterEach, expect, test, vi } from "vitest"

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"
import { styleGuidelineKeys } from "../src/features/style-guidelines/styleGuidelinesApi"

installMessages("nb", JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown)
setLanguage("nb")
const { StyleGuidelines } = await import("../src/features/style-guidelines/StyleGuidelines")

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test("keeps retry disabled and shows progress while the guideline list reloads", async () => {
  let requests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    if (new URL(request.url).pathname === "/api/v1/style-guidelines") {
      requests++
      if (requests === 1) return Response.json({ message: "Temporary failure" }, { status: 503 })
      return new Promise<Response>((resolve) => {
        resolveRetry = resolve
      })
    }
    throw new Error(`Unexpected request: ${request.method} ${new URL(request.url).pathname}`)
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const user = userEvent.setup()
  render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <StyleGuidelines isAdmin={false} refreshSession={async () => {}} />
      </QueryClientProvider>
    </MemoryRouter>,
  )

  const retryButton = (await screen.findByRole("button", { name: "Prøv igjen" })) as HTMLButtonElement
  await user.click(retryButton)

  expect(retryButton.disabled).toBe(true)
  const status = await screen.findByRole("status")
  expect(status.textContent).toContain("Laster samlinger")
  expect(status.querySelector(".animate-spin")).toBeTruthy()
  expect(status.parentElement?.getAttribute("aria-busy")).toBe("true")
  expect(requests).toBe(2)

  resolveRetry?.(Response.json([]))
  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
  expect(screen.getByText("Det finnes ingen samlinger ennå.")).toBeTruthy()
})

test("hides the empty collection state after a 503 until a retry succeeds", async () => {
  let requests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    if (new URL(request.url).pathname === "/api/v1/style-guidelines") {
      requests++
      if (requests === 2) return Response.json({ message: "Temporary failure" }, { status: 503 })
      if (requests === 3) return new Promise<Response>((resolve) => (resolveRetry = resolve))
      return Response.json([])
    }
    throw new Error(`Unexpected request: ${request.method} ${new URL(request.url).pathname}`)
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const user = userEvent.setup()
  render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <StyleGuidelines isAdmin={false} refreshSession={async () => {}} />
      </QueryClientProvider>
    </MemoryRouter>,
  )

  expect(await screen.findByText("Det finnes ingen samlinger ennå.")).toBeTruthy()
  await queryClient.invalidateQueries({ queryKey: styleGuidelineKeys.lists() })
  expect(await screen.findByText("Kunne ikke hente samlingene.")).toBeTruthy()
  expect(screen.queryByText("Det finnes ingen samlinger ennå.")).toBeNull()

  await user.click(screen.getByRole("button", { name: "Prøv igjen" }))
  expect((await screen.findByRole("status")).textContent).toContain("Laster samlinger")
  expect(requests).toBe(3)
  resolveRetry?.(Response.json([]))

  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
  expect(screen.getByText("Det finnes ingen samlinger ennå.")).toBeTruthy()
})

test("keeps guideline detail retry disabled and shows progress while the collection reloads", async () => {
  let detailRequests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const path = new URL(request.url).pathname
    if (path === "/api/v1/style-guidelines") {
      return Response.json([{ id: "guideline-1", name: "Samling", beverageType: "BEER", isDefault: false }])
    }
    if (path === "/api/v1/style-guidelines/guideline-1") {
      detailRequests++
      if (detailRequests === 1) return Response.json({ message: "Temporary failure" }, { status: 503 })
      return new Promise<Response>((resolve) => {
        resolveRetry = resolve
      })
    }
    throw new Error(`Unexpected request: ${request.method} ${path}`)
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const user = userEvent.setup()
  render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <StyleGuidelines isAdmin={false} refreshSession={async () => {}} />
      </QueryClientProvider>
    </MemoryRouter>,
  )

  const retryButton = (await screen.findByRole("button", { name: "Prøv igjen" })) as HTMLButtonElement
  await user.click(retryButton)

  expect(retryButton.disabled).toBe(true)
  const status = await screen.findByRole("status")
  expect(status.textContent).toContain("Laster samlingen")
  expect(status.querySelector(".animate-spin")).toBeTruthy()
  expect(status.parentElement?.getAttribute("aria-busy")).toBe("true")
  expect(detailRequests).toBe(2)

  resolveRetry?.(
    Response.json({ id: "guideline-1", name: "Samling", beverageType: "BEER", isDefault: false, versions: [] }),
  )
  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
  expect(screen.getByRole("option", { name: "Samling" })).toBeTruthy()
})

test("hides the no-versions state after a 503 refresh and restores it after retry", async () => {
  let detailRequests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const path = new URL(request.url).pathname
    if (path === "/api/v1/style-guidelines") {
      return Response.json([{ id: "guideline-1", name: "Samling", beverageType: "BEER", isDefault: false }])
    }
    if (path === "/api/v1/style-guidelines/guideline-1") {
      detailRequests++
      if (detailRequests === 2) return Response.json({ message: "Temporary failure" }, { status: 503 })
      if (detailRequests === 3) return new Promise<Response>((resolve) => (resolveRetry = resolve))
      return Response.json({
        id: "guideline-1",
        name: "Samling",
        beverageType: "BEER",
        isDefault: false,
        versions: [],
      })
    }
    throw new Error(`Unexpected request: ${request.method} ${path}`)
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const user = userEvent.setup()
  render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <StyleGuidelines isAdmin={false} refreshSession={async () => {}} />
      </QueryClientProvider>
    </MemoryRouter>,
  )

  const emptyVersionOption = "Ingen versjoner"
  expect(await screen.findByRole("option", { name: emptyVersionOption })).toBeTruthy()
  await queryClient.invalidateQueries({ queryKey: styleGuidelineKeys.detail("guideline-1") })
  expect(await screen.findByText("Kunne ikke hente samlingen.")).toBeTruthy()
  expect(screen.queryByRole("option", { name: emptyVersionOption })).toBeNull()
  expect(screen.getByRole("option", { name: "Velg versjon" })).toBeTruthy()

  await user.click(screen.getByRole("button", { name: "Prøv igjen" }))
  expect(detailRequests).toBe(3)
  resolveRetry?.(
    Response.json({
      id: "guideline-1",
      name: "Samling",
      beverageType: "BEER",
      isDefault: false,
      versions: [],
    }),
  )
  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
  expect(screen.getByRole("option", { name: emptyVersionOption })).toBeTruthy()
})

test("keeps version retry disabled and shows progress while the style version reloads", async () => {
  let versionRequests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const path = new URL(request.url).pathname
    if (path === "/api/v1/style-guidelines") {
      return Response.json([{ id: "guideline-1", name: "Samling", beverageType: "BEER", isDefault: false }])
    }
    if (path === "/api/v1/style-guidelines/guideline-1") {
      return Response.json({
        id: "guideline-1",
        name: "Samling",
        beverageType: "BEER",
        isDefault: false,
        versions: [{ id: "version-1", label: "2026", isDefault: true, hasOriginalSource: false }],
      })
    }
    if (path === "/api/v1/style-guidelines/guideline-1/versions/version-1") {
      versionRequests++
      if (versionRequests === 1) return Response.json({ message: "Temporary failure" }, { status: 503 })
      return new Promise<Response>((resolve) => {
        resolveRetry = resolve
      })
    }
    throw new Error(`Unexpected request: ${request.method} ${path}`)
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const user = userEvent.setup()
  render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <StyleGuidelines isAdmin={false} refreshSession={async () => {}} />
      </QueryClientProvider>
    </MemoryRouter>,
  )

  const retryButton = (await screen.findByRole("button", { name: "Prøv igjen" })) as HTMLButtonElement
  await user.click(retryButton)

  expect(retryButton.disabled).toBe(true)
  const status = await screen.findByRole("status")
  expect(status.textContent).toContain("Laster versjonen")
  expect(status.querySelector(".animate-spin")).toBeTruthy()
  expect(status.parentElement?.getAttribute("aria-busy")).toBe("true")
  expect(versionRequests).toBe(2)

  resolveRetry?.(Response.json({ id: "version-1", label: "2026", categories: [] }))
  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
  expect(screen.getByRole("heading", { name: "Stiler" })).toBeTruthy()
})

test("hides the empty styles state after a version 503 until retry succeeds", async () => {
  let versionRequests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const path = new URL(request.url).pathname
    if (path === "/api/v1/style-guidelines") {
      return Response.json([{ id: "guideline-1", name: "Samling", beverageType: "BEER", isDefault: false }])
    }
    if (path === "/api/v1/style-guidelines/guideline-1") {
      return Response.json({
        id: "guideline-1",
        name: "Samling",
        beverageType: "BEER",
        isDefault: false,
        versions: [{ id: "version-1", label: "2026", isDefault: true, hasOriginalSource: false }],
      })
    }
    if (path === "/api/v1/style-guidelines/guideline-1/versions/version-1") {
      versionRequests++
      if (versionRequests === 2) return Response.json({ message: "Temporary failure" }, { status: 503 })
      if (versionRequests === 3) return new Promise<Response>((resolve) => (resolveRetry = resolve))
      return Response.json({ id: "version-1", label: "2026", categories: [] })
    }
    throw new Error(`Unexpected request: ${request.method} ${path}`)
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const user = userEvent.setup()
  render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <StyleGuidelines isAdmin={false} refreshSession={async () => {}} />
      </QueryClientProvider>
    </MemoryRouter>,
  )

  expect(await screen.findByText("Fant ingen stiler.")).toBeTruthy()
  await queryClient.invalidateQueries({
    queryKey: styleGuidelineKeys.version({ guidelineId: "guideline-1", versionId: "version-1" }),
  })
  expect(await screen.findByText("Kunne ikke hente versjonen.")).toBeTruthy()
  expect(screen.queryByText("Fant ingen stiler.")).toBeNull()

  await user.click(screen.getByRole("button", { name: "Prøv igjen" }))
  expect(screen.getByText(/Laster versjonen/)).toBeTruthy()
  expect(versionRequests).toBe(3)
  resolveRetry?.(Response.json({ id: "version-1", label: "2026", categories: [] }))

  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
  expect(screen.getByText("Fant ingen stiler.")).toBeTruthy()
})
