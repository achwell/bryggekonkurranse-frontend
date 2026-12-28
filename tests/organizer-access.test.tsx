import { readFile } from "node:fs/promises"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, cleanup, within, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createElement } from "react"
import { MemoryRouter, Outlet, Route, Routes } from "react-router"
import { beforeEach, afterEach, beforeAll, expect, test, vi } from "vitest"

import { competitionOrganizerKeys } from "../src/features/competitions/competitionsApi"
import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let Competitions: typeof import("../src/features/competitions/Competitions").Competitions
let CompetitionOrganizersEditor: typeof import("../src/features/competitions/CompetitionOrganizersEditor").CompetitionOrganizersEditor

beforeAll(async () => {
  installMessages(
    "nb",
    JSON.parse(await readFile(`${process.cwd()}/../backend/src/main/resources/i18n/nb.json`, "utf8")),
  )
  ;({ Competitions } = await import("../src/features/competitions/Competitions"))
  ;({ CompetitionOrganizersEditor } = await import("../src/features/competitions/CompetitionOrganizersEditor"))
})

beforeEach(() => {
  setLanguage("nb")
  // oxlint-disable-next-line frontend-style/arrow-functions
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  // oxlint-disable-next-line frontend-style/arrow-functions
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test("retries loading competition organizers after a request fails", async () => {
  let requests = 0
  vi.stubGlobal("fetch", async () => {
    requests++
    if (requests === 1) return Response.json({ message: "Temporary failure" }, { status: 503 })
    return Response.json({
      candidates: [{ id: "123e4567-e89b-12d3-a456-426614174000", name: "Ola arrangør", active: true }],
      selectedIds: [],
    })
  })
  const view = render(
    createElement(
      QueryClientProvider,
      { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
      createElement(CompetitionOrganizersEditor, {
        competitionId: "competition-1",
        onClose: () => {},
        onSave: async () => {},
      }),
    ),
  )
  const user = userEvent.setup()

  await user.click(await view.findByRole("button", { name: "Prøv igjen" }))

  expect(await view.findByText("Ola arrangør")).toBeTruthy()
  expect(requests).toBe(2)
})

test("disables organizer retry and shows progress while the retry request is pending", async () => {
  let requests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  vi.stubGlobal("fetch", async () => {
    requests++
    if (requests === 1) return Response.json({ message: "Temporary failure" }, { status: 503 })
    return new Promise<Response>((resolve) => {
      resolveRetry = resolve
    })
  })
  const view = render(
    createElement(
      QueryClientProvider,
      { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
      createElement(CompetitionOrganizersEditor, {
        competitionId: "competition-retry-loading",
        onClose: () => {},
        onSave: async () => {},
      }),
    ),
  )
  const user = userEvent.setup()

  const retryButton = await view.findByRole("button", { name: "Prøv igjen" })
  await user.click(retryButton)

  expect((await view.findByRole("button", { name: "Prøv igjen" })).hasAttribute("disabled")).toBe(true)
  const status = await view.findByRole("status")
  expect(status.textContent).toContain("Laster arrangører")
  expect(status.querySelector(".animate-spin")).toBeTruthy()
  expect(requests).toBe(2)

  await user.click(retryButton)
  expect(requests).toBe(2)

  resolveRetry?.(
    Response.json({
      candidates: [{ id: "123e4567-e89b-12d3-a456-426614174000", name: "Ola arrangør", active: true }],
      selectedIds: [],
    }),
  )
  expect(await view.findByText("Ola arrangør")).toBeTruthy()
})

test("hides the no-organizers state after a 503 until a retry succeeds", async () => {
  let requests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    requests++
    if (requests === 2) return Response.json({ message: "Temporary failure" }, { status: 503 })
    if (requests === 3) return new Promise<Response>((resolve) => (resolveRetry = resolve))
    return Response.json({ candidates: [], selectedIds: [] })
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const view = render(
    createElement(
      QueryClientProvider,
      { client: queryClient },
      createElement(CompetitionOrganizersEditor, {
        competitionId: "empty-organizers",
        onClose: () => {},
        onSave: async () => {},
      }),
    ),
  )
  const user = userEvent.setup()

  expect(await view.findByText("Ingen andre arrangører er tilgjengelige.")).toBeTruthy()
  await queryClient.invalidateQueries({ queryKey: competitionOrganizerKeys.detail("empty-organizers") })
  expect(await view.findByText("Kunne ikke hente arrangørene.")).toBeTruthy()
  expect(view.queryByText("Ingen andre arrangører er tilgjengelige.")).toBeNull()

  await user.click(view.getByRole("button", { name: "Prøv igjen" }))
  expect((await view.findByRole("status")).textContent).toContain("Laster arrangører")
  expect(requests).toBe(3)
  resolveRetry?.(Response.json({ candidates: [], selectedIds: [] }))

  await waitFor(() => expect(view.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
  expect(view.getByText("Ingen andre arrangører er tilgjengelige.")).toBeTruthy()
})

test("competition judging is available only to authorised organisers", async () => {
  const competition = {
    id: "competition-1",
    organizationId: "org",
    organizerId: "owner",
    coOrganizerIds: ["assigned"],
    name: "Konkurranse",
    status: "PLANNING",
    judgingStages: ["PRELIMINARY", "CATEGORY_FINAL", "OVERALL_FINAL"],
    preliminaryAdvances: 3,
    categoryFinalAdvances: 1,
    styleVersions: [],
  }
  const entry = {
    id: "entry-1",
    name: "Uplanlagt bidrag",
    style: { categoryNumber: 1, code: "1A", name: "Stil", guidelineName: "Samling", versionLabel: "2025" },
    assignments: [],
    ineligibleJudgeIds: [],
  }
  const workspace = {
    entries: [entry],
    judges: [{ id: "judge", name: "Dommernavn" }],
    sites: [{ id: "site", name: "Sted", versionId: "version", categoryNumber: 1, judgeIds: ["judge"] }],
    rounds: [
      {
        id: "round",
        siteId: "site",
        name: "Rundenavn",
        stage: "PRELIMINARY",
        closed: false,
        entryIds: [],
        ineligibleJudgeIds: [],
      },
    ],
    historicalSites: [],
    panels: [],
  }
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const request = input instanceof Request ? input : new Request(input)
    const path = new URL(request.url).pathname
    const payload =
      path === "/api/v1/competitions/competition-1/judging"
        ? workspace
        : path === "/api/v1/competitions/competition-1"
          ? competition
          : path === "/api/v1/competitions/page"
            ? { items: [competition], page: 0, size: 10, totalItems: 1, totalPages: 1 }
            : null
    if (payload === null) throw new Error(`Unexpected request: ${request.method} ${path}`)
    return new Response(JSON.stringify(payload), { headers: { "content-type": "application/json" } })
  })
  const viewFor = (id: string, roles: string[]) => {
    const organizationRoles = roles.filter(
      (role): role is import("../src/api/generated/types.gen").OrganizationRole =>
        role === "ADMIN" || role === "ORGANIZER" || role === "JUDGE",
    )
    const profile = {
      id,
      name: id,
      roles: roles.includes("BREWER") ? (["BREWER"] as Array<"BREWER">) : [],
      organizations: [{ id: "org", name: "Demo", organizationNumber: "123456789", roles: organizationRoles }],
      profileComplete: false,
      profile: {
        first_name: null,
        last_name: null,
        address: null,
        zip: null,
        city: null,
        phone: null,
        email: null,
        judge_qualifications: [],
      },
      pictureSource: "NONE" as const,
      customPictureAvailable: false,
      judgeQualifications: [],
    }
    return render(
      createElement(
        QueryClientProvider,
        { client: new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } }) },
        createElement(
          MemoryRouter,
          { initialEntries: ["/konkurranser?konkurranse=competition-1"] },
          createElement(
            Routes,
            null,
            createElement(
              Route,
              { element: createElement(Outlet, { context: { profile, refreshSession: async () => {} } }) },
              createElement(Route, {
                path: "*",
                element: createElement(Competitions, { profile, refreshSession: async () => {} }),
              }),
            ),
          ),
        ),
      ),
    )
  }
  for (const id of ["owner", "assigned"]) {
    const view = viewFor(id, ["ORGANIZER"])
    const user = userEvent.setup()
    await user.click(await within(view.container).findByRole("tab", { name: "Bedømmingsplan" }))
    await waitFor(() => expect(view.container.textContent).toMatch(/Rundenavn/))
    expect(view.container.textContent).toMatch(/Dommernavn/)
    expect(view.container.textContent).toMatch(/Uplanlagt bidrag/)
    await user.click(within(view.container).getByRole("button", { name: "Opprett Flight" }))
    expect(within(view.container).getByRole("dialog")).toBeTruthy()
    expect(within(view.container).getByLabelText("Dømmested")).toBeTruthy()
    expect(view.container.textContent.includes("Administrer arrangører")).toBe(id === "owner")
    view.unmount()
  }
  const admin = viewFor("admin", ["ADMIN"])
  expect(await within(admin.container).findByRole("button", { name: "Administrer arrangører" })).toBeTruthy()
  admin.unmount()
  const other = viewFor("other", ["ORGANIZER"])
  expect(await within(other.container).findByRole("tab", { name: "Resultater" })).toBeTruthy()
  expect(within(other.container).queryByRole("tab", { name: "Bedømmingsplan" })).toBeNull()
  other.unmount()
  const brewer = viewFor("assigned", ["BREWER"])
  expect(await within(brewer.container).findByRole("tab", { name: "Resultater" })).toBeTruthy()
  expect(within(brewer.container).queryByRole("tab", { name: "Bedømmingsplan" })).toBeNull()
  brewer.unmount()
})
