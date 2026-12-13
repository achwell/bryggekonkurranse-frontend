import assert from "node:assert/strict"
import { after, afterEach, before, test } from "node:test"

import { configureStore } from "@reduxjs/toolkit"
import { JSDOM } from "jsdom"
import { createElement } from "react"
import { Provider } from "react-redux"
import { MemoryRouter } from "react-router"
import { createServer } from "vite"

import { readCatalog } from "../scripts/message-catalogs.mjs"

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" })
globalThis.window = dom.window
globalThis.document = dom.window.document
globalThis.localStorage = dom.window.localStorage
Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true })
for (const name of [
  "HTMLElement",
  "HTMLInputElement",
  "HTMLSelectElement",
  "HTMLTextAreaElement",
  "MutationObserver",
  "FormData",
]) {
  globalThis[name] = dom.window[name]
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true
// The dialog methods need the element as their `this` value.
// oxlint-disable-next-line frontend-style/arrow-functions
dom.window.HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
// oxlint-disable-next-line frontend-style/arrow-functions
dom.window.HTMLDialogElement.prototype.close = function () {
  this.open = false
}

const originalFetch = globalThis.fetch
let server
let authApi
let CompetitionEditor
let CompetitionTable
let CompetitionDetailView
let render
let cleanup
let waitFor
let userEvent
let setLanguage

before(async () => {
  ;({ render, cleanup, waitFor } = await import("@testing-library/react"))
  ;({ default: userEvent } = await import("@testing-library/user-event"))
  server = await createServer({
    server: { middlewareMode: true, preTransformRequests: false, ws: false },
    appType: "custom",
  })
  const { installMessages } = await server.ssrLoadModule("/src/i18n/messages.ts")
  for (const language of ["en", "nb"]) installMessages(language, await readCatalog(language))
  ;({ setLanguage } = await server.ssrLoadModule("/src/i18n/language.ts"))
  setLanguage("nb")
  ;({ authApi } = await server.ssrLoadModule("/src/features/auth/sessionApi.ts"))
  ;({ CompetitionEditor } = await server.ssrLoadModule("/src/features/competitions/CompetitionEditor.tsx"))
  ;({ CompetitionTable } = await server.ssrLoadModule("/src/features/competitions/CompetitionTable.tsx"))
  ;({ CompetitionDetailView } = await server.ssrLoadModule("/src/features/competitions/CompetitionDetailView.tsx"))
})

afterEach(() => {
  cleanup()
  globalThis.fetch = originalFetch
})

after(async () => {
  await server?.close()
  dom.window.close()
})

const sourceCompetition = {
  id: "previous-competition",
  name: "Fjorårets konkurranse",
  eventDate: "2024-02-29",
  registrationDeadline: "2024-01-31",
  description: "Tidligere konkurransebeskrivelse",
  styleVersions: [],
  coOrganizerIds: [],
  judgingStages: ["PRELIMINARY", "CATEGORY_FINAL", "OVERALL_FINAL"],
  preliminaryAdvances: 3,
  categoryFinalAdvances: 2,
  shareCategoryReviews: true,
  showJudgeNames: true,
  status: "ARCHIVED",
}

test("copies competition settings and moves event and registration dates to the next year", async () => {
  globalThis.fetch = async (request) => {
    const path = new URL(request.url).pathname
    if (path === "/api/v1/style-guidelines") {
      return new Response("[]", { headers: { "content-type": "application/json" } })
    }
    throw new Error(`Unexpected request: ${path}`)
  }
  const store = configureStore({
    reducer: { [authApi.reducerPath]: authApi.reducer },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(authApi.middleware),
  })
  const saved = []
  const view = render(
    createElement(
      Provider,
      { store },
      createElement(CompetitionEditor, {
        copySources: [sourceCompetition],
        onClose: () => {},
        onSave: async (body) => saved.push(body),
      }),
    ),
  )
  const user = userEvent.setup()
  await user.selectOptions(await view.findByRole("combobox", { name: "Kopier oppsett fra en tidligere konkurranse" }), [
    sourceCompetition.id,
  ])
  await waitFor(() => {
    assert.equal(view.getByLabelText("Dato").value, "28.02.2025")
    assert.equal(view.getByLabelText("Påmeldingsfrist").value, "31.01.2025")
  })
  assert.equal(view.getByRole("checkbox", { name: "Vis dommernavn på dommerskjema" }).checked, true)
  assert.equal(view.getByRole("checkbox", { name: /Del bedømminger i kategorien/ }).checked, true)
  assert.equal(view.getByRole("textbox", { name: "Beskrivelse" }).value, sourceCompetition.description)
  assert.deepEqual(
    view.getAllByRole("spinbutton").map((input) => input.value),
    ["3", "2"],
  )

  await user.type(view.getByRole("textbox", { name: /Konkurransenavn/ }), "Ny konkurranse")
  await user.click(view.getByRole("button", { name: "Lagre" }))
  await waitFor(() => assert.equal(saved.length, 1))
  assert.equal(saved[0].eventDate, "2025-02-28")
  assert.equal(saved[0].registrationDeadline, "2025-01-31")
  assert.equal(saved[0].description, sourceCompetition.description)
  assert.equal(saved[0].showJudgeNames, true)
  assert.equal(saved[0].shareCategoryReviews, true)
  assert.equal(saved[0].preliminaryAdvances, 3)
  assert.equal(saved[0].categoryFinalAdvances, 2)
  assert.equal(saved[0].copyFromCompetitionId, sourceCompetition.id)
})

test("active and archived tabs filter competitions by archived status", async () => {
  const competitions = [
    { id: "planning", name: "Planlegging", status: "PLANNING", styleVersions: [] },
    { id: "completed", name: "Fullført", status: "COMPLETED", styleVersions: [] },
    { id: "archived", name: "Arkivert", status: "ARCHIVED", styleVersions: [] },
  ]
  const view = render(createElement(MemoryRouter, null, createElement(CompetitionTable, { competitions })))
  const ids = () =>
    new Set([...view.container.querySelectorAll("[data-competition-id]")].map((link) => link.dataset.competitionId))
  assert.deepEqual(ids(), new Set(["planning", "completed"]))

  await userEvent.setup().click(view.getByRole("tab", { name: "Arkiverte" }))
  assert.deepEqual(ids(), new Set(["archived"]))

  await userEvent.setup().click(view.getByRole("tab", { name: "Aktive" }))
  assert.deepEqual(ids(), new Set(["planning", "completed"]))
})

test("return to registration is disabled after the registration deadline", async () => {
  globalThis.fetch = async () => new Response("{}", { status: 503 })
  const store = configureStore({
    reducer: { [authApi.reducerPath]: authApi.reducer },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(authApi.middleware),
  })
  const view = render(
    createElement(
      Provider,
      { store },
      createElement(
        MemoryRouter,
        null,
        createElement(CompetitionDetailView, {
          context: {
            selected: {
              id: "competition-1",
              organizationId: "org",
              name: "Dømmekonkurranse",
              organizerId: "organizer-1",
              coOrganizerIds: [],
              eventDate: null,
              registrationDeadline: "2000-01-01",
              description: null,
              styleVersions: [],
              judgingStages: ["PRELIMINARY"],
              preliminaryAdvances: 1,
              categoryFinalAdvances: 1,
              shareCategoryReviews: false,
              showJudgeNames: false,
              status: "JUDGING",
              hasEntries: true,
              hasJudgingBeenDone: false,
            },
            profile: { id: "organizer-1", roles: [], organizations: [{ id: "org", roles: ["ORGANIZER"] }] },
            onBack: () => {},
            onEdit: () => {},
            onStatusChange: async () => {},
            refreshSession: async () => {},
          },
        }),
      ),
    ),
  )
  assert.equal(view.getByRole("button", { name: "Tilbake til påmelding" }).disabled, true)
})
