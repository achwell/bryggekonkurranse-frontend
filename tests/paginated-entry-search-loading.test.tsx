import { readFile } from "node:fs/promises"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"
import { afterEach, expect, it, vi } from "vitest"

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"

installMessages("nb", JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown)
setLanguage("nb")

const { BeerEntries } = await import("../src/features/competitions/BeerEntries")
const { JudgeAssignments } = await import("../src/features/judging/JudgeAssignments")

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const renderWithQueryClient = (children: ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>
      {children}
    </QueryClientProvider>,
  )

const pageResponse = (items: unknown[]) =>
  Response.json({ items, page: 0, size: 10, totalItems: items.length, totalPages: 1 })

it("keeps beer entry search and sort controls while hiding old rows during a delayed search", async () => {
  let resolveSearch: ((response: Response) => void) | undefined
  let requests = 0
  const entry = (name: string) => ({
    id: name,
    name,
    style: {
      styleId: "style-1",
      versionId: "version-1",
      guidelineName: "Norbrygg",
      versionLabel: "2025",
      categoryNumber: 1,
      categoryName: "Lys",
      code: "1A",
      name: "Lager",
    },
    beverageType: "BEER",
    customFields: [],
  })
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)
    if (url.pathname.endsWith("/entries/page")) {
      requests++
      if (url.searchParams.get("search")) {
        return new Promise<Response>((resolve) => {
          resolveSearch = resolve
        })
      }
      return Promise.resolve(pageResponse([entry("Gammelt bidrag")]))
    }
    return Promise.resolve(Response.json({ headerName: "X-CSRF-TOKEN", token: "test-token" }))
  })
  const user = userEvent.setup()
  renderWithQueryClient(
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
    />,
  )

  const section = screen.getByRole("region", { name: "Mine påmeldinger" })
  await within(section).findByRole("heading", { name: "Gammelt bidrag" })
  await user.type(within(section).getByRole("searchbox"), "nytt")

  await waitFor(() => expect(requests).toBe(2))
  expect(within(section).getByRole("searchbox")).toBeTruthy()
  expect(within(section).getByLabelText("Navn")).toBeTruthy()
  expect(within(section).getByRole("status").textContent).toContain("Laster påmeldinger")
  expect(section.querySelector(".entry-results")?.getAttribute("aria-busy")).toBe("true")
  expect(within(section).queryByRole("heading", { name: "Gammelt bidrag" })).toBeNull()

  resolveSearch?.(pageResponse([entry("Nytt bidrag")]))
  expect(await within(section).findByRole("heading", { name: "Nytt bidrag" })).toBeTruthy()
  expect(section.querySelector(".entry-results")?.getAttribute("aria-busy")).toBe("false")
})

it("keeps judge assignment search and sort controls while hiding old rows during a delayed search", async () => {
  let resolveSearch: ((response: Response) => void) | undefined
  let requests = 0
  const assignment = (styleName: string) => ({
    id: styleName,
    entryId: "a1b2c3d4-e5f6-4a7b-8c9d-0123456789ab",
    style: {
      styleId: "style-1",
      versionId: "version-1",
      guidelineName: "Norbrygg",
      versionLabel: "2025",
      categoryNumber: 1,
      categoryName: "Lys",
      code: "1A",
      name: styleName,
    },
    beverageType: "BEER",
    judgeName: "Dommer",
    judgeQualifications: [],
    customFields: [],
  })
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)
    if (url.pathname.endsWith("/judge-assignments/page")) {
      requests++
      if (url.searchParams.get("search")) {
        return new Promise<Response>((resolve) => {
          resolveSearch = resolve
        })
      }
      return Promise.resolve(pageResponse([assignment("Gammel stil")]))
    }
    return Promise.resolve(Response.json({ headerName: "X-CSRF-TOKEN", token: "test-token" }))
  })
  const user = userEvent.setup()
  renderWithQueryClient(
    <JudgeAssignments competitionId="competition-1" competitionName="Konkurranse" refreshSession={async () => {}} />,
  )

  const section = screen.getByRole("region", { name: "Mine dommeroppdrag" })
  await within(section).findByText(/Gammel stil/)
  await user.type(within(section).getByRole("searchbox"), "nytt")

  await waitFor(() => expect(requests).toBe(2))
  expect(within(section).getByRole("searchbox")).toBeTruthy()
  expect(within(section).getByLabelText("Navn")).toBeTruthy()
  expect(within(section).getByRole("status").textContent).toContain("Laster dommeroppdrag")
  expect(section.querySelector(".assignment-results")?.getAttribute("aria-busy")).toBe("true")
  expect(within(section).queryByText(/Gammel stil/)).toBeNull()

  resolveSearch?.(pageResponse([assignment("Ny stil")]))
  expect(await within(section).findByText(/Ny stil/)).toBeTruthy()
  expect(section.querySelector(".assignment-results")?.getAttribute("aria-busy")).toBe("false")
})
