import { readFile } from "node:fs/promises"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router"
import { afterEach, expect, test, vi } from "vitest"

import type { Profile } from "../src/api/generated/types.gen"
import { invalidateCompetitionPages } from "../src/features/competitions/competitionsApi"
import { installMessages } from "../src/i18n/messages"

installMessages("nb", JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown)
vi.mock("../src/features/competitions/CompetitionWorkspace", () => ({ CompetitionWorkspace: () => null }))
const { Competitions } = await import("../src/features/competitions/Competitions")

const profile = (role: "MASTER" | "BREWER"): Profile => ({
  id: `${role.toLowerCase()}-1`,
  name: "Testbruker",
  roles: [role],
  organizations: [],
  profileComplete: true,
  profile: {
    first_name: "Test",
    middle_name: null,
    last_name: "Bruker",
    address: null,
    zip: null,
    city: null,
    phone: null,
    email: "test@example.test",
    judge_qualifications: [],
  },
  pictureSource: "NONE",
  customPictureAvailable: false,
  judgeQualifications: [],
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test.each([
  { role: "MASTER" as const, view: "dommer", emptyMessage: "Du har ingen tildelte bidrag i denne konkurransen." },
  { role: "BREWER" as const, view: "brygger", emptyMessage: "Det finnes ingen konkurranser ennå." },
])("shows mobile $view competition list errors and retries after 503", async ({ role, view, emptyMessage }) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  let pageRequests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const path = new URL(request.url).pathname
    if (path === "/api/v1/competitions/page") {
      pageRequests++
      if (pageRequests === 2) return Response.json({ message: "Temporary failure" }, { status: 503 })
      if (pageRequests === 3) return new Promise<Response>((resolve) => (resolveRetry = resolve))
      return Response.json({ items: [], page: 0, size: 10, totalItems: 0, totalPages: 0 })
    }
    if (path === "/api/v1/competitions/my-judge-assignments") return Response.json([])
    throw new Error(`Unexpected request: ${request.method} ${path}`)
  })

  const matchMedia = vi.fn(() => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
  vi.stubGlobal("matchMedia", matchMedia)
  Object.defineProperty(window, "matchMedia", { value: matchMedia, configurable: true })

  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={[`/konkurranser?mobil=${view}`]}>
      <QueryClientProvider client={queryClient}>
        <Competitions profile={profile(role)} refreshSession={async () => {}} />
      </QueryClientProvider>
    </MemoryRouter>,
  )

  expect(await screen.findByText(emptyMessage)).toBeTruthy()
  await invalidateCompetitionPages(queryClient)

  expect(await screen.findByText("Kunne ikke hente konkurransene.")).toBeTruthy()
  expect(screen.queryByText(emptyMessage)).toBeNull()
  const retryButton = screen.getByRole("button", { name: "Prøv igjen" }) as HTMLButtonElement
  await user.click(retryButton)

  expect(retryButton.disabled).toBe(true)
  expect((await screen.findByRole("status")).textContent).toContain("Laster konkurranser")
  expect(pageRequests).toBe(3)
  resolveRetry?.(Response.json({ items: [], page: 0, size: 10, totalItems: 0, totalPages: 0 }))

  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
  expect(screen.queryByText("Kunne ikke hente konkurransene.")).toBeNull()
  expect(screen.getByText(emptyMessage)).toBeTruthy()
})
