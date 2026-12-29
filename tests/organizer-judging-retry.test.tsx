import { readFile } from "node:fs/promises"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, test, vi } from "vitest"

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"
import { judgingWorkspaceKeys } from "../src/features/judging/judgingApi"

installMessages("nb", JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown)
setLanguage("nb")
const { OrganizerJudging } = await import("../src/features/judging/OrganizerJudging")

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test("keeps retry disabled and shows a spinner while the judging plan reloads", async () => {
  let requests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    if (new URL(request.url).pathname.endsWith("/judging")) {
      requests++
      if (requests === 1) return Response.json({ message: "Temporary failure" }, { status: 503 })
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
      <OrganizerJudging
        competitionId="competition-1"
        versions={[]}
        competition={{
          id: "competition-1",
          name: "Konkurranse",
          status: "PLANNING",
          openToAllBrewers: true,
          styleVersions: [],
          coOrganizerIds: [],
          judgingStages: [],
          preliminaryAdvances: 1,
          categoryFinalAdvances: 1,
          shareCategoryReviews: false,
          showJudgeNames: false,
          hasEntries: false,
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
  expect(status.textContent).toContain("Laster bedømmingsplanen")
  expect(status.querySelector(".animate-spin")).toBeTruthy()
  expect(requests).toBe(2)

  resolveRetry?.(
    Response.json({
      judges: [],
      sites: [],
      historicalSites: [],
      panels: [],
      entries: [],
      rounds: [],
      disqualificationAllowed: true,
    }),
  )
  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
})

test("hides empty judging-plan states after a 503 refresh and restores them after retry", async () => {
  let requests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    if (new URL(request.url).pathname.endsWith("/judging")) {
      requests++
      if (requests === 2) return Response.json({ message: "Temporary failure" }, { status: 503 })
      if (requests === 3) return new Promise<Response>((resolve) => (resolveRetry = resolve))
      return Response.json({
        judges: [],
        sites: [],
        historicalSites: [],
        panels: [],
        entries: [],
        rounds: [],
        disqualificationAllowed: true,
      })
    }
    return Response.json({ headerName: "X-CSRF-TOKEN", token: "test-token" })
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={queryClient}>
      <OrganizerJudging
        competitionId="competition-1"
        versions={[]}
        competition={{
          id: "competition-1",
          name: "Konkurranse",
          status: "PLANNING",
          openToAllBrewers: true,
          styleVersions: [],
          coOrganizerIds: [],
          judgingStages: [],
          preliminaryAdvances: 1,
          categoryFinalAdvances: 1,
          shareCategoryReviews: false,
          showJudgeNames: false,
          hasEntries: false,
          hasJudgingBeenDone: false,
          readyForJudging: false,
        }}
        refreshSession={async () => {}}
      />
    </QueryClientProvider>,
  )

  const emptyMessages = [
    "Dømmesteder vises når en kategori har påmeldte bidrag.",
    "Det er ingen bidrag i konkurransen ennå.",
    "Ingen navngitte dommerpaneler er opprettet.",
    "Ingen Flights er opprettet ennå.",
  ]
  for (const message of emptyMessages) expect(await screen.findByText(message)).toBeTruthy()
  await queryClient.invalidateQueries({ queryKey: judgingWorkspaceKeys.detail("competition-1") })
  expect(await screen.findByText("Kunne ikke hente bedømmingsplanen.")).toBeTruthy()
  for (const message of emptyMessages) expect(screen.queryByText(message)).toBeNull()

  await user.click(screen.getByRole("button", { name: "Prøv igjen" }))
  expect(requests).toBe(3)
  resolveRetry?.(
    Response.json({
      judges: [],
      sites: [],
      historicalSites: [],
      panels: [],
      entries: [],
      rounds: [],
      disqualificationAllowed: true,
    }),
  )
  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
  for (const message of emptyMessages) expect(screen.getByText(message)).toBeTruthy()
})
