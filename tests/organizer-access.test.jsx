import { readFile } from "node:fs/promises"

import { configureStore } from "@reduxjs/toolkit"
import { render, cleanup, within, waitFor, act } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createElement } from "react"
import { Provider } from "react-redux"
import { MemoryRouter, Outlet, Route, Routes } from "react-router"
// @vitest-environment jsdom
import { beforeEach, afterEach, beforeAll, expect, test, vi } from "vitest"

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let authApi
let Competitions

beforeAll(async () => {
  installMessages(
    "nb",
    JSON.parse(await readFile(`${process.cwd()}/../backend/src/main/resources/i18n/nb.json`, "utf8")),
  )
  ;({ authApi } = await import("../src/features/auth/sessionApi"))
  ;({ Competitions } = await import("../src/features/competitions/Competitions"))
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
  const store = configureStore({
    reducer: { [authApi.reducerPath]: authApi.reducer },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(authApi.middleware),
  })
  await store.dispatch(authApi.util.upsertQueryData("competitions", "org", [competition]))
  await store.dispatch(authApi.util.upsertQueryData("judgingWorkspace", competition.id, workspace))
  vi.stubGlobal("fetch", async (request) => {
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
  const viewFor = (id, roles) => {
    const profile = {
      id,
      roles: roles.includes("BREWER") ? roles : [],
      organizations: [{ id: "org", name: "Demo", roles }],
    }
    return render(
      createElement(
        Provider,
        { store },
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
    await act(async () => user.click(await within(view.container).findByRole("tab", { name: "Bedømmingsplan" })))
    await waitFor(() => expect(view.container.textContent).toMatch(/Rundenavn/))
    expect(view.container.textContent).toMatch(/Dommernavn/)
    expect(view.container.textContent).toMatch(/Uplanlagt bidrag/)
    await act(async () => user.click(within(view.container).getByRole("button", { name: "Opprett Flight" })))
    expect(within(view.container).getByRole("dialog")).toBeTruthy()
    expect(within(view.container).getByLabelText("Dømmested")).toBeTruthy()
    expect(view.container.textContent.includes("Administrer arrangører")).toBe(id === "owner")
    view.unmount()
  }
  const admin = viewFor("admin", ["ADMIN"])
  expect(within(admin.container).getByRole("button", { name: "Administrer arrangører" })).toBeTruthy()
  admin.unmount()
  const other = viewFor("other", ["ORGANIZER"])
  expect(within(other.container).getByRole("tab", { name: "Resultater" })).toBeTruthy()
  expect(within(other.container).queryByRole("tab", { name: "Bedømmingsplan" })).toBeNull()
  other.unmount()
  const brewer = viewFor("assigned", ["BREWER"])
  expect(within(brewer.container).queryByRole("tab", { name: "Bedømmingsplan" })).toBeNull()
  brewer.unmount()
})
