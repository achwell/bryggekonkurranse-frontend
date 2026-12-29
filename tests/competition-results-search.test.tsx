import { readFile } from "node:fs/promises"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, test, vi } from "vitest"

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"
import { competitionResultPageKeys, competitionResultsPreviewKeys } from "../src/features/results/resultsApi"

const catalog = JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown
installMessages("nb", catalog)
setLanguage("nb")
const { CompetitionResults } = await import("../src/features/results/CompetitionResults")

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test("sends one published-results search request after rapid typing", async () => {
  const searches: string[] = []
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)
    if (url.pathname === "/api/v1/competitions/competition-1/results/page") {
      searches.push(url.searchParams.get("search") ?? "")
      return Response.json({ items: [], page: 0, size: 25, totalItems: 1, totalPages: 1 })
    }
    if (url.pathname === "/api/v1/competitions/competition-1/results") {
      return Response.json({
        publishedAt: "2026-12-25T12:00:00Z",
        results: [],
        unscoredEntries: 0,
        publishedRounds: [
          { id: "round-1", name: "Finale", results: [], myResults: [], categoryReviews: [], resultCount: 1 },
        ],
      })
    }
    throw new Error(`Unexpected request: ${request.method} ${url.pathname}`)
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const user = userEvent.setup({ delay: 10 })

  render(
    <QueryClientProvider client={queryClient}>
      <CompetitionResults competitionId="competition-1" canPublish={false} refreshSession={async () => {}} />
    </QueryClientProvider>,
  )

  await waitFor(() => expect(searches).toEqual([]))
  await user.click(await screen.findByText("Publisert resultatliste", { selector: "summary" }))
  await waitFor(() => expect(searches).toEqual([""]))
  await user.type(await screen.findByRole("searchbox"), "porter")

  await waitFor(() => expect(searches).toEqual(["", "porter"]))
})

test("does not load the next competition's published results until its list is opened", async () => {
  const pageRequests = new Map<string, number>()
  const summaryRequests: string[] = []
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)
    const competitionId = url.pathname.split("/")[4]
    if (url.pathname.endsWith("/results/page")) {
      pageRequests.set(competitionId, (pageRequests.get(competitionId) ?? 0) + 1)
      return Response.json({ items: [], page: 0, size: 25, totalItems: 1, totalPages: 1 })
    }
    if (url.pathname.endsWith("/results")) {
      summaryRequests.push(competitionId)
      return Response.json({
        publishedAt: "2026-12-25T12:00:00Z",
        results: [],
        unscoredEntries: 0,
        publishedRounds: [
          { id: "round-1", name: "Finale", results: [], myResults: [], categoryReviews: [], resultCount: 1 },
        ],
      })
    }
    throw new Error(`Unexpected request: ${request.method} ${url.pathname}`)
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const user = userEvent.setup()
  const view = render(
    <QueryClientProvider client={queryClient}>
      <CompetitionResults competitionId="competition-1" canPublish={false} refreshSession={async () => {}} />
    </QueryClientProvider>,
  )

  await waitFor(() => expect(summaryRequests).toEqual(["competition-1"]))
  await user.click(await screen.findByText("Publisert resultatliste", { selector: "summary" }))
  await waitFor(() => expect(pageRequests.get("competition-1")).toBe(1))

  view.rerender(
    <QueryClientProvider client={queryClient}>
      <CompetitionResults competitionId="competition-2" canPublish={false} refreshSession={async () => {}} />
    </QueryClientProvider>,
  )

  await waitFor(() => expect(summaryRequests).toEqual(["competition-1", "competition-2"]))
  const newSummary = await screen.findByText("Publisert resultatliste", { selector: "summary" })
  expect(newSummary.closest("details")?.open).toBe(false)
  expect(pageRequests.get("competition-2")).toBeUndefined()

  await user.click(newSummary)
  await waitFor(() => expect(pageRequests.get("competition-2")).toBe(1))
})

test("resets published-result filters and pagination when switching competitions", async () => {
  const pageQueries: Array<{
    competitionId: string
    page: number
    size: number
    search: string
    sort: string
    direction: string
  }> = []
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)
    const competitionId = url.pathname.split("/")[4]
    if (url.pathname.endsWith("/results/page")) {
      pageQueries.push({
        competitionId,
        page: Number(url.searchParams.get("page")),
        size: Number(url.searchParams.get("size")),
        search: url.searchParams.get("search") ?? "",
        sort: url.searchParams.get("sort") ?? "",
        direction: url.searchParams.get("direction") ?? "",
      })
      return Response.json({
        items: [],
        page: Number(url.searchParams.get("page")),
        size: Number(url.searchParams.get("size")),
        totalItems: 52,
        totalPages: 3,
      })
    }
    if (url.pathname.endsWith("/results")) {
      return Response.json({
        publishedAt: "2026-12-25T12:00:00Z",
        results: [],
        unscoredEntries: 0,
        publishedRounds: [
          { id: "round-1", name: "Finale", results: [], myResults: [], categoryReviews: [], resultCount: 1 },
        ],
      })
    }
    throw new Error(`Unexpected request: ${request.method} ${url.pathname}`)
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const user = userEvent.setup()
  const view = render(
    <QueryClientProvider client={queryClient}>
      <CompetitionResults competitionId="competition-1" canPublish={false} refreshSession={async () => {}} />
    </QueryClientProvider>,
  )

  await screen.findByText(/25\. desember 2026/)
  await user.click(screen.getByText("Publisert resultatliste", { selector: "summary" }))
  await waitFor(() => expect(pageQueries.at(-1)?.competitionId).toBe("competition-1"))
  await user.type(await screen.findByRole("searchbox"), "porter")
  await waitFor(() => expect(pageQueries.at(-1)?.search).toBe("porter"))

  await user.click(screen.getByRole("button", { name: "Rader per side: 25" }))
  await user.click(screen.getByRole("button", { name: "50" }))
  await user.click(screen.getByRole("button", { name: "Sorter etter: Plassering" }))
  await user.click(screen.getByRole("button", { name: "Stigende" }))
  await user.click(screen.getByRole("button", { name: "Neste" }))
  await waitFor(() => {
    expect(pageQueries.at(-1)).toMatchObject({
      competitionId: "competition-1",
      page: 1,
      size: 50,
      search: "porter",
      sort: "name",
      direction: "desc",
    })
  })

  view.rerender(
    <QueryClientProvider client={queryClient}>
      <CompetitionResults competitionId="competition-2" canPublish={false} refreshSession={async () => {}} />
    </QueryClientProvider>,
  )
  await screen.findByText(/25\. desember 2026/)
  const newSummary = screen.getByText("Publisert resultatliste", { selector: "summary" })
  expect(newSummary.closest("details")?.open).toBe(false)
  expect(pageQueries.at(-1)?.competitionId).toBe("competition-1")

  await user.click(newSummary)
  await waitFor(() => {
    expect(pageQueries.at(-1)).toMatchObject({
      competitionId: "competition-2",
      page: 0,
      size: 25,
      search: "",
      sort: "rank",
      direction: "asc",
    })
  })
  expect((await screen.findByRole("searchbox")).getAttribute("value")).toBe("")
  expect(screen.getByRole("button", { name: "Rader per side: 25" })).toBeTruthy()
})

test("shows an empty state when the published-results search has no matches", async () => {
  const searches: string[] = []
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)
    if (url.pathname === "/api/v1/competitions/competition-1/results/page") {
      const search = url.searchParams.get("search") ?? ""
      searches.push(search)
      return Response.json({
        items: [],
        page: 0,
        size: 25,
        totalItems: search ? 0 : 1,
        totalPages: search ? 0 : 1,
      })
    }
    if (url.pathname === "/api/v1/competitions/competition-1/results") {
      return Response.json({
        publishedAt: "2026-12-25T12:00:00Z",
        results: [],
        unscoredEntries: 0,
        publishedRounds: [
          { id: "round-1", name: "Finale", results: [], myResults: [], categoryReviews: [], resultCount: 1 },
        ],
      })
    }
    throw new Error(`Unexpected request: ${request.method} ${url.pathname}`)
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const user = userEvent.setup()

  render(
    <QueryClientProvider client={queryClient}>
      <CompetitionResults competitionId="competition-1" canPublish={false} refreshSession={async () => {}} />
    </QueryClientProvider>,
  )

  await waitFor(() => expect(searches).toEqual([]))
  await user.click(await screen.findByText("Publisert resultatliste", { selector: "summary" }))
  await waitFor(() => expect(searches).toEqual([""]))
  await user.type(await screen.findByRole("searchbox"), "ukjent")

  await waitFor(() => expect(searches).toEqual(["", "ukjent"]))
  expect(await screen.findByText("Ingen publiserte resultater samsvarer med søket.")).toBeTruthy()
  expect(screen.queryByRole("table", { name: "Publisert resultatliste" })).toBeNull()
})

test("hides the empty published-results state after a 503 refresh and restores it after retry", async () => {
  let pageRequests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)
    if (url.pathname.endsWith("/results/page")) {
      pageRequests++
      if (pageRequests === 2) return Response.json({ message: "Temporary failure" }, { status: 503 })
      if (pageRequests === 3) return new Promise<Response>((resolve) => (resolveRetry = resolve))
      return Response.json({ items: [], page: 0, size: 25, totalItems: 0, totalPages: 0 })
    }
    if (url.pathname.endsWith("/results")) {
      return Response.json({
        publishedAt: "2026-12-25T12:00:00Z",
        results: [],
        unscoredEntries: 0,
        publishedRounds: [
          { id: "round-1", name: "Finale", results: [], myResults: [], categoryReviews: [], resultCount: 1 },
        ],
      })
    }
    throw new Error(`Unexpected request: ${request.method} ${url.pathname}`)
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={queryClient}>
      <CompetitionResults competitionId="competition-1" canPublish={false} refreshSession={async () => {}} />
    </QueryClientProvider>,
  )

  await user.click(await screen.findByText("Publisert resultatliste", { selector: "summary" }))
  const emptyMessage = "Ingen publiserte resultater samsvarer med søket."
  expect(await screen.findByText(emptyMessage)).toBeTruthy()
  await queryClient.invalidateQueries({ queryKey: competitionResultPageKeys.competition("competition-1") })
  expect(await screen.findByText("Kunne ikke hente resultatlisten.")).toBeTruthy()
  expect(screen.queryByText(emptyMessage)).toBeNull()

  await user.click(screen.getByRole("button", { name: "Prøv igjen" }))
  expect(pageRequests).toBe(3)
  resolveRetry?.(Response.json({ items: [], page: 0, size: 25, totalItems: 0, totalPages: 0 }))
  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
  expect(screen.getByText(emptyMessage)).toBeTruthy()
})

test("shows a loading message while the published results page is pending", async () => {
  let pageRequests = 0
  let finishPageRequest: ((response: Response) => void) | undefined
  const pendingPage = new Promise<Response>((resolve) => {
    finishPageRequest = resolve
  })
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)
    if (url.pathname === "/api/v1/competitions/competition-1/results/page") {
      pageRequests++
      return pendingPage
    }
    if (url.pathname === "/api/v1/competitions/competition-1/results") {
      return Response.json({
        publishedAt: "2026-12-25T12:00:00Z",
        results: [],
        unscoredEntries: 0,
        publishedRounds: [
          { id: "round-1", name: "Finale", results: [], myResults: [], categoryReviews: [], resultCount: 1 },
        ],
      })
    }
    throw new Error(`Unexpected request: ${request.method} ${url.pathname}`)
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })

  render(
    <QueryClientProvider client={queryClient}>
      <CompetitionResults competitionId="competition-1" canPublish={false} refreshSession={async () => {}} />
    </QueryClientProvider>,
  )

  await screen.findByText(/25\. desember 2026/)
  expect(pageRequests).toBe(0)
  await userEvent.setup().click(await screen.findByText("Publisert resultatliste", { selector: "summary" }))
  await screen.findByText("Laster resultatlisten …")
  expect(pageRequests).toBe(1)
  const resultPage = screen
    .getByText("Publisert resultatliste", { selector: "summary" })
    .closest("details")
    ?.querySelector(".published-results-page")
  expect(resultPage?.getAttribute("aria-busy")).toBe("true")
  finishPageRequest?.(Response.json({ items: [], page: 0, size: 25, totalItems: 0, totalPages: 0 }))
  await waitFor(() => expect(screen.queryByText("Laster resultatlisten …")).toBeNull())
  expect(resultPage?.getAttribute("aria-busy")).toBe("false")
})

test("retries the published results page after a 503 response", async () => {
  let pageRequests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)
    if (url.pathname === "/api/v1/competitions/competition-1/results/page") {
      pageRequests++
      if (pageRequests === 1) return Response.json({ message: "Temporary failure" }, { status: 503 })
      return new Promise<Response>((resolve) => {
        resolveRetry = resolve
      })
    }
    if (url.pathname === "/api/v1/competitions/competition-1/results") {
      return Response.json({
        publishedAt: "2026-12-25T12:00:00Z",
        results: [],
        unscoredEntries: 0,
        publishedRounds: [
          { id: "round-1", name: "Finale", results: [], myResults: [], categoryReviews: [], resultCount: 1 },
        ],
      })
    }
    throw new Error(`Unexpected request: ${request.method} ${url.pathname}`)
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const user = userEvent.setup()

  render(
    <QueryClientProvider client={queryClient}>
      <CompetitionResults competitionId="competition-1" canPublish={false} refreshSession={async () => {}} />
    </QueryClientProvider>,
  )

  await user.click(await screen.findByText("Publisert resultatliste", { selector: "summary" }))
  await screen.findByRole("alert")
  expect(screen.getByRole("button", { name: "Prøv igjen" })).toBeTruthy()
  expect(pageRequests).toBe(1)

  const retryButton = screen.getByRole("button", { name: "Prøv igjen" }) as HTMLButtonElement
  await user.click(retryButton)
  expect(retryButton.disabled).toBe(true)
  const status = await screen.findByRole("status")
  expect(status.textContent).toContain("Laster resultatlisten")
  expect(status.querySelector(".animate-spin")).toBeTruthy()
  expect(pageRequests).toBe(2)

  await user.click(retryButton)
  expect(pageRequests).toBe(2)

  resolveRetry?.(
    Response.json({
      items: [
        {
          entryId: "entry-1",
          rank: 1,
          name: "Vinnerøl",
          style: { categoryNumber: 1, code: "1A", name: "Pilsner", guidelineName: "Guide", versionLabel: "2026" },
          averageScore: 45,
          reviewCount: 2,
        },
      ],
      page: 0,
      size: 25,
      totalItems: 1,
      totalPages: 1,
    }),
  )
  await user.click(await screen.findByText("Publisert resultatliste", { selector: "summary" }))

  expect(await screen.findByText("Vinnerøl")).toBeTruthy()
  expect(pageRequests).toBe(2)
})

test("waits for a refreshed preview before showing the publish conflict after HTTP 409", async () => {
  let previewRequests = 0
  let resolvePreviewRefresh: ((response: Response) => void) | undefined
  const delayedPreview = new Promise<Response>((resolve) => {
    resolvePreviewRefresh = resolve
  })
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)
    if (url.pathname === "/api/v1/competitions/competition-1/results") {
      return Response.json({
        publishedAt: null,
        results: [],
        unscoredEntries: 0,
        publishedRounds: [],
        closedRounds: [],
      })
    }
    if (url.pathname === "/api/v1/competitions/competition-1/results/preview") {
      previewRequests++
      if (previewRequests === 1) {
        return Response.json({
          results: [{ entryId: "entry-1", name: "Testbidrag" }],
          unscoredEntries: 0,
          pendingReviews: 0,
          rounds: [],
        })
      }
      return delayedPreview
    }
    if (url.pathname === "/api/v1/competitions/competition-1/results/publish") {
      return Response.json({ message: "Results cannot be published yet" }, { status: 409 })
    }
    if (url.pathname === "/api/v1/auth/csrf") {
      return Response.json({ token: "csrf-token", headerName: "X-CSRF-TOKEN" })
    }
    throw new Error(`Unexpected request: ${request.method} ${url.pathname}`)
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={queryClient}>
      <CompetitionResults competitionId="competition-1" canPublish refreshSession={async () => {}} />
    </QueryClientProvider>,
  )

  await user.click(await screen.findByRole("button", { name: "Publiser resultater" }))
  const dialog = screen.getByRole("dialog", { name: "Publiser resultater" })
  await user.click(screen.getByRole("button", { name: "Publiser" }))

  await waitFor(() => expect(previewRequests).toBe(2))
  expect(dialog.querySelector("form")?.getAttribute("aria-busy")).toBe("true")
  expect(screen.queryByRole("alert")).toBeNull()

  resolvePreviewRefresh?.(Response.json({ results: [], unscoredEntries: 0, pendingReviews: 1, rounds: [] }))
  expect(await within(dialog).findByRole("alert")).toBeTruthy()
  expect(dialog.querySelector("form")?.getAttribute("aria-busy")).toBe("false")
})

test("hides the no-rounds state after a 503 until the preview retry succeeds", async () => {
  let previewRequests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)
    if (url.pathname === "/api/v1/competitions/competition-1/results") {
      return Response.json({ publishedAt: null, results: [], unscoredEntries: 0 })
    }
    if (url.pathname === "/api/v1/competitions/competition-1/results/preview") {
      previewRequests++
      if (previewRequests === 2) return Response.json({ message: "Temporary failure" }, { status: 503 })
      if (previewRequests === 3) return new Promise<Response>((resolve) => (resolveRetry = resolve))
      return Response.json({ results: [], unscoredEntries: 0, pendingReviews: 0, rounds: [] })
    }
    throw new Error(`Unexpected request: ${request.method} ${url.pathname}`)
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={queryClient}>
      <CompetitionResults competitionId="competition-1" canPublish refreshSession={async () => {}} />
    </QueryClientProvider>,
  )

  const emptyMessage = "Ingen Flights er opprettet ennå."
  expect(await screen.findByText(emptyMessage)).toBeTruthy()
  await queryClient.invalidateQueries({ queryKey: competitionResultsPreviewKeys.detail("competition-1") })
  expect(await screen.findByText("Kunne ikke hente resultatlisten.")).toBeTruthy()
  expect(screen.queryByText(emptyMessage)).toBeNull()

  await user.click(screen.getByRole("button", { name: "Prøv igjen" }))
  expect((await screen.findByRole("status")).textContent).toContain("Laster resultatlisten")
  expect(previewRequests).toBe(3)
  resolveRetry?.(Response.json({ results: [], unscoredEntries: 0, pendingReviews: 0, rounds: [] }))

  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
  expect(screen.getByText(emptyMessage)).toBeTruthy()
})
