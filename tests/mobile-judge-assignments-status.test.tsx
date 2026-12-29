import { readFile } from "node:fs/promises"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router"
import { afterEach, expect, test, vi } from "vitest"

import type { Profile } from "../src/api/generated/types.gen"
import { installMessages } from "../src/i18n/messages"

installMessages("nb", JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown)
vi.mock("../src/features/competitions/CompetitionWorkspace", () => ({ CompetitionWorkspace: () => null }))
const { Competitions } = await import("../src/features/competitions/Competitions")

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test("hides the empty mobile judge state after a lookup error and restores it after retry", async () => {
  let assignmentRequests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const path = new URL(request.url).pathname
    if (path === "/api/v1/competitions/page") {
      return Response.json({
        items: [
          {
            id: "competition-1",
            name: "Tildelt konkurranse",
            status: "JUDGING",
            openToAllBrewers: false,
            styleVersions: [],
            coOrganizerIds: [],
            judgingStages: ["PRELIMINARY"],
            preliminaryAdvances: 1,
            categoryFinalAdvances: 1,
            shareCategoryReviews: false,
            showJudgeNames: false,
            hasEntries: true,
            hasJudgingBeenDone: false,
            readyForJudging: true,
          },
        ],
        page: 0,
        size: 10,
        totalItems: 1,
        totalPages: 1,
      })
    }
    if (path === "/api/v1/competitions/my-judge-assignments") {
      assignmentRequests++
      if (assignmentRequests === 1) return Response.json({ message: "Temporary failure" }, { status: 503 })
      return new Promise<Response>((resolve) => {
        resolveRetry = resolve
      })
    }
    throw new Error(`Unexpected request: ${request.method} ${path}`)
  })

  const profile: Profile = {
    id: "judge-1",
    name: "Dommer",
    roles: ["MASTER"],
    organizations: [],
    profileComplete: true,
    profile: {
      first_name: "Dommer",
      middle_name: null,
      last_name: "Test",
      address: null,
      zip: null,
      city: null,
      phone: null,
      email: "judge@example.test",
      judge_qualifications: [],
    },
    pictureSource: "NONE",
    customPictureAvailable: false,
    judgeQualifications: [],
  }
  const matchMedia = vi.fn(() => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
  vi.stubGlobal("matchMedia", matchMedia)
  Object.defineProperty(window, "matchMedia", { value: matchMedia, configurable: true })
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={["/konkurranser?mobil=dommer"]}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>
        <Competitions profile={profile} refreshSession={async () => {}} />
      </QueryClientProvider>
    </MemoryRouter>,
  )

  const retryButton = (await screen.findByRole("button", { name: "Prøv igjen" })) as HTMLButtonElement
  expect(await screen.findByText("Kunne ikke hente dommeroppdragene.")).toBeTruthy()
  const emptyMessage = "Du har ingen tildelte bidrag i denne konkurransen."
  expect(screen.queryByText(emptyMessage)).toBeNull()
  await user.click(retryButton)

  expect(retryButton.disabled).toBe(true)
  const status = await screen.findByRole("status")
  expect(status.textContent).toContain("Laster dommeroppdrag")
  expect(status.querySelector(".animate-spin")).toBeTruthy()
  expect(assignmentRequests).toBe(2)

  resolveRetry?.(Response.json([]))
  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
  expect(screen.queryByText("Kunne ikke hente dommeroppdragene.")).toBeNull()
  expect(screen.getByText(emptyMessage)).toBeTruthy()
})
