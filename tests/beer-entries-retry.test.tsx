import { readFile } from "node:fs/promises"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, test, vi } from "vitest"

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"
import { beerEntryKeys } from "../src/features/competitions/beerEntriesApi"

installMessages("nb", JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown)
setLanguage("nb")
const { BeerEntries } = await import("../src/features/competitions/BeerEntries")

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test("keeps retry disabled and shows a spinner while beer entries reload", async () => {
  let pageRequests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    if (new URL(request.url).pathname.endsWith("/entries/page")) {
      pageRequests++
      if (pageRequests === 1) return Response.json({ message: "Temporary failure" }, { status: 503 })
      return new Promise<Response>((resolve) => {
        resolveRetry = resolve
      })
    }
    return Response.json({ headerName: "X-CSRF-TOKEN", token: "test-token" })
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={queryClient}>
      <BeerEntries
        competition={{
          id: "competition-1",
          name: "Competition",
          openToAllBrewers: true,
          status: "REGISTRATION",
          styleVersions: [],
          coOrganizerIds: [],
          judgingStages: [],
          preliminaryAdvances: 1,
          categoryFinalAdvances: 1,
          shareCategoryReviews: false,
          showJudgeNames: false,
          hasEntries: true,
          hasJudgingBeenDone: false,
          readyForJudging: false,
        }}
        refreshSession={async () => {}}
      />
    </QueryClientProvider>,
  )

  const retryButton = (await screen.findByRole("button", { name: "Prøv igjen" })) as HTMLButtonElement
  await user.click(retryButton)

  expect(retryButton.disabled).toBe(true)
  const status = await screen.findByRole("status")
  expect(status.textContent).toContain("Laster påmeldinger")
  expect(status.querySelector(".animate-spin")).toBeTruthy()
  expect(pageRequests).toBe(2)

  resolveRetry?.(Response.json({ items: [], page: 0, size: 10, totalItems: 0, totalPages: 0 }))
  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
})

test("hides the empty entries state after a 503 refresh and restores it after retry", async () => {
  let pageRequests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    if (new URL(request.url).pathname.endsWith("/entries/page")) {
      pageRequests++
      if (pageRequests === 2) return Response.json({ message: "Temporary failure" }, { status: 503 })
      if (pageRequests === 3) return new Promise<Response>((resolve) => (resolveRetry = resolve))
      return Response.json({ items: [], page: 0, size: 10, totalItems: 0, totalPages: 0 })
    }
    return Response.json({ headerName: "X-CSRF-TOKEN", token: "test-token" })
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={queryClient}>
      <BeerEntries
        competition={{
          id: "competition-1",
          name: "Competition",
          openToAllBrewers: true,
          status: "REGISTRATION",
          styleVersions: [],
          coOrganizerIds: [],
          judgingStages: [],
          preliminaryAdvances: 1,
          categoryFinalAdvances: 1,
          shareCategoryReviews: false,
          showJudgeNames: false,
          hasEntries: true,
          hasJudgingBeenDone: false,
          readyForJudging: false,
        }}
        refreshSession={async () => {}}
      />
    </QueryClientProvider>,
  )

  const emptyMessage = "Du har ingen påmeldinger i denne konkurransen."
  expect(await screen.findByText(emptyMessage)).toBeTruthy()
  await queryClient.invalidateQueries({
    queryKey: beerEntryKeys.competition("competition-1"),
  })
  expect(await screen.findByText("Kunne ikke hente påmeldingene.")).toBeTruthy()
  expect(screen.queryByText(emptyMessage)).toBeNull()

  await user.click(screen.getByRole("button", { name: "Prøv igjen" }))
  expect(pageRequests).toBe(3)
  resolveRetry?.(Response.json({ items: [], page: 0, size: 10, totalItems: 0, totalPages: 0 }))
  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
  expect(screen.getByText(emptyMessage)).toBeTruthy()
})
