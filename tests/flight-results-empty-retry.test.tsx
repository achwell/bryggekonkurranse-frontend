import { readFile } from "node:fs/promises"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, test, vi } from "vitest"

import { competitionRoundResultsKeys } from "../src/features/results/resultsApi"
import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"

installMessages("nb", JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown)
setLanguage("nb")
const { FlightResultsList } = await import("../src/features/results/FlightResultsList")

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test("hides the no-results state after a 503 refresh and restores it after retry", async () => {
  const roundId = "123e4567-e89b-12d3-a456-426614174000"
  let requests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    if (new URL(request.url).pathname.endsWith(`/results/rounds/${roundId}/page`)) {
      requests++
      if (requests === 2) return Response.json({ message: "Temporary failure" }, { status: 503 })
      if (requests === 3) return new Promise<Response>((resolve) => (resolveRetry = resolve))
      return Response.json({ items: [], page: 0, size: 10, totalItems: 0, totalPages: 0 })
    }
    throw new Error(`Unexpected request: ${request.method} ${new URL(request.url).pathname}`)
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={queryClient}>
      <FlightResultsList
        competitionId="competition-1"
        ownEntries={new Set<string>()}
        results={[{ id: roundId, name: "Finale", results: [], resultCount: 0, categoryReviews: [], myResults: [] }]}
      />
    </QueryClientProvider>,
  )

  const emptyMessage = "Ingen resultater er klare for rangering ennå."
  await user.click(await screen.findByText("Finale", { selector: "summary" }))
  expect(await screen.findByText(emptyMessage)).toBeTruthy()
  await queryClient.invalidateQueries({ queryKey: competitionRoundResultsKeys.competition("competition-1") })
  expect(await screen.findByText("Kunne ikke hente resultatlisten.")).toBeTruthy()
  expect(screen.queryByText(emptyMessage)).toBeNull()

  await user.click(screen.getByRole("button", { name: "Prøv igjen" }))
  expect(requests).toBe(3)
  resolveRetry?.(Response.json({ items: [], page: 0, size: 10, totalItems: 0, totalPages: 0 }))
  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
  expect(screen.getByText(emptyMessage)).toBeTruthy()
})
