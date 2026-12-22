import assert from "node:assert/strict"
import { after, afterEach, before, test } from "node:test"

import { configureStore } from "@reduxjs/toolkit"
import { JSDOM } from "jsdom"
import { createElement } from "react"
import { Provider } from "react-redux"
import { Link, MemoryRouter, useLocation } from "react-router"
import { createServer } from "vite"

import { readCatalog } from "../scripts/message-catalogs.mjs"

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" })
const originalMatchMedia = dom.window.matchMedia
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
let CompetitionPageContent
let filterJudgeAssignmentCompetitions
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
  ;({ CompetitionPageContent } = await server.ssrLoadModule("/src/features/competitions/CompetitionPageContent.tsx"))
  ;({ filterJudgeAssignmentCompetitions } = await server.ssrLoadModule(
    "/src/features/competitions/competitionPageModel.ts",
  ))
})

afterEach(() => {
  cleanup()
  globalThis.fetch = originalFetch
  dom.window.matchMedia = originalMatchMedia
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

test("allows choosing a page size when the competitions fit on one page", async () => {
  const LocationProbe = () => createElement("output", null, useLocation().search)
  const view = render(createElement(
    MemoryRouter,
    null,
    createElement(CompetitionTable, { competitions: [{ id: "one", name: "Én konkurranse", status: "PLANNING", styleVersions: [] }], totalPages: 1 }),
    createElement(LocationProbe),
  ))
  const user = userEvent.setup()
  const sizeControl = view.getByRole("button", { name: "Rader per side: 10" })
  await user.click(sizeControl)
  await user.click(view.getByRole("button", { name: "25" }))
  await waitFor(() => assert.equal(new URLSearchParams(view.container.querySelector("output").textContent.slice(1)).get("size"), "25"))
  assert.ok(view.getByRole("button", { name: "Rader per side: 25" }))
})

test("all-competitions bottom-nav destination opens the all-competitions section on mobile", async () => {
  dom.window.matchMedia = (query) => ({
    matches: query === "(max-width: 639px)",
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })
  const view = render(
    createElement(
      MemoryRouter,
      { initialEntries: ["/konkurranser"] },
      createElement(
        "div",
        null,
        createElement(Link, { to: "/konkurranser#all-competitions" }, "Alle konkurranser"),
        createElement(CompetitionPageContent, {
          model: {
            status: "ready",
            profile: { roles: [], organizations: [] },
            competitions: [
              { id: "one", name: "Konkurranse én", status: "PLANNING", styleVersions: [] },
              { id: "two", name: "Konkurranse to", status: "REGISTRATION", styleVersions: [] },
            ],
            view: { kind: "list" },
            ownEntriesLoading: false,
          },
          listRef: { current: null },
        }),
      ),
    ),
  )
  assert.equal(view.container.querySelector("#all-competitions button").getAttribute("aria-expanded"), "false")
  await userEvent.setup().click(view.getByRole("link", { name: "Alle konkurranser" }))
  await waitFor(() =>
    assert.equal(view.container.querySelector("#all-competitions button").getAttribute("aria-expanded"), "true"),
  )
})

test("all-competitions section is hidden when there is only one competition", () => {
  dom.window.matchMedia = (query) => ({
    matches: query === "(max-width: 639px)",
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })
  const view = render(
    createElement(
      MemoryRouter,
      null,
      createElement(CompetitionPageContent, {
        model: {
          status: "ready",
          profile: { roles: [], organizations: [] },
          competitions: [{ id: "one", name: "Konkurranse én", status: "PLANNING", styleVersions: [] }],
          view: { kind: "list" },
          ownEntriesLoading: false,
        },
        listRef: { current: null },
      }),
    ),
  )
  assert.equal(view.container.querySelector("#all-competitions"), null)
})

test("mobile all-competitions section uses the server total rather than the current page length", () => {
  dom.window.matchMedia = (query) => ({
    matches: query === "(max-width: 639px)",
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })
  const view = render(
    createElement(
      MemoryRouter,
      null,
      createElement(CompetitionPageContent, {
        model: {
          status: "ready",
          profile: { roles: [], organizations: [] },
          competitions: [{ id: "one", name: "Konkurranse én", status: "PLANNING", styleVersions: [] }],
          totalItems: 3,
          page: 0,
          totalPages: 3,
          view: { kind: "list" },
          ownEntriesLoading: false,
        },
        listRef: { current: null },
      }),
    ),
  )

  assert.ok(view.container.querySelector("#all-competitions"))
})

test("empty filtered competition pages show the no-results message", () => {
  const view = render(
    createElement(
      MemoryRouter,
      { initialEntries: ["/konkurranser?sok=ukjent"] },
      createElement(CompetitionPageContent, {
        model: {
          status: "ready",
          profile: { roles: [], organizations: [] },
          competitions: [],
          totalItems: 0,
          page: 0,
          totalPages: 0,
          view: { kind: "list" },
          ownEntriesLoading: false,
        },
        listRef: { current: null },
      }),
    ),
  )

  assert.ok(view.getByText("Fant ingen konkurranser."))
  assert.ok(view.getByRole("searchbox"), "the search control must remain available to clear a no-results filter")
})

test("mobile judge tab shows only competitions with an actual assignment", () => {
  dom.window.matchMedia = (query) => ({
    matches: query === "(max-width: 639px)",
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })
  const competitions = [
    { id: "assigned", name: "Tildelt konkurranse", status: "JUDGING", styleVersions: [] },
    { id: "other", name: "Annen pågående konkurranse", status: "JUDGING", styleVersions: [] },
  ]
  const visible = filterJudgeAssignmentCompetitions(competitions, ["assigned"])
  const view = render(
    createElement(
      MemoryRouter,
      { initialEntries: ["/konkurranser?mobil=dommer"] },
      createElement(CompetitionPageContent, {
        model: {
          status: "ready",
          profile: { roles: [], organizations: [] },
          competitions: visible,
          view: { kind: "list" },
          ownEntriesLoading: false,
        },
        listRef: { current: null },
      }),
    ),
  )
  assert.ok(view.getByText("Tildelt konkurranse"))
  assert.equal(view.queryByText("Annen pågående konkurranse"), null)
  assert.equal(view.container.querySelector(".mobile__start-screen") !== null, true)
})

test("mobile judge flow opens the assigned competition and renders its assigned entries", async () => {
  dom.window.matchMedia = (query) => ({
    matches: query === "(max-width: 639px)",
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })
  const assignment = {
    id: "assignment-1",
    entryId: "entry-1",
    style: {
      categoryNumber: 1,
      code: "1A",
      name: "Pilsner",
      guidelineName: "Styleguide",
      versionLabel: "2025",
      categoryName: "Lys lager",
    },
    review: null,
    round: { id: "round-1", name: "Runde 1", siteName: "Bord 1", stage: "PRELIMINARY", closed: false },
    beverageType: "CIDER",
    judgeName: "Dommer",
    judgeQualifications: [],
    customFields: [],
  }
  let savedReview
  globalThis.fetch = async (input, init = {}) => {
    const url = typeof input === "string" ? input : input.url
    const method = init.method ?? input.method
    if (url.includes("judge-assignments/assignment-1") && method === "PUT") {
      savedReview = JSON.parse(init.body ?? (await input.clone().text()))
      return new Response(null, { status: 200 })
    }
    if (url.includes("judge-assignments/page"))
      return Response.json({ items: [assignment], page: 0, size: 10, totalItems: 1, totalPages: 1 })
    return new Response(JSON.stringify([assignment]), { status: 200, headers: { "content-type": "application/json" } })
  }
  const competition = {
    id: "assigned",
    name: "Tildelt konkurranse",
    organizationId: "org-1",
    organizerId: null,
    coOrganizerIds: [],
    status: "JUDGING",
    eventDate: null,
    registrationDeadline: null,
    description: null,
    styleVersions: [],
    judgingStages: ["PRELIMINARY"],
    preliminaryAdvances: 1,
    categoryFinalAdvances: 1,
    shareCategoryReviews: false,
    showJudgeNames: false,
    hasEntries: true,
    hasJudgingBeenDone: false,
  }
  const profile = { id: "judge-1", roles: [], organizations: [{ id: "org-1", roles: ["JUDGE"] }] }
  const store = configureStore({
    reducer: { [authApi.reducerPath]: authApi.reducer },
    middleware: (getDefault) => getDefault().concat(authApi.middleware),
  })
  const Screen = () => {
    const location = useLocation()
    const params = new URLSearchParams(location.search)
    if (params.has("konkurranse"))
      return createElement(CompetitionDetailView, {
        context: {
          selected: competition,
          profile,
          ownEntryIds: [],
          ownEntriesLoading: false,
          onBack: () => {},
          onEdit: () => {},
          onStatusChange: async () => {},
          refreshSession: async () => {},
        },
      })
    return createElement(
      "div",
      null,
      createElement(CompetitionPageContent, {
        model: {
          status: "ready",
          profile,
          competitions: filterJudgeAssignmentCompetitions([competition], ["assigned"]),
          view: { kind: "list" },
          ownEntriesLoading: false,
        },
        listRef: { current: null },
      }),
    )
  }
  const view = render(
    createElement(
      Provider,
      { store },
      createElement(MemoryRouter, { initialEntries: ["/konkurranser?mobil=dommer"] }, createElement(Screen)),
    ),
  )
  const user = userEvent.setup()
  await user.click(view.getByRole("link", { name: /Tildelt konkurranse/ }))
  await view.findByRole("tab", { name: /judge/i }).catch(async () => view.findByRole("tabpanel"))
  await waitFor(() => assert.ok(view.getByText(/Pilsner/)))
  assert.ok(view.getByText(/ENTRY1/))
  await user.click(view.getByRole("button", { name: "Bedøm bidrag" }))
  await user.clear(view.container.querySelector('input[name="score"]'))
  await user.type(view.container.querySelector('input[name="score"]'), "42")
  await user.click(view.getByRole("button", { name: "Lagre" }))
  await waitFor(() => assert.equal(savedReview?.score, 42))
  assert.ok(view.getByText(/lagret/i))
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

for (const scenario of [
  { name: "no flights", hasEntries: false },
  { name: "an entry not placed in a flight", hasEntries: true },
]) {
  test(`start judging is disabled with ${scenario.name}`, () => {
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
                registrationDeadline: null,
                description: null,
                styleVersions: [],
                judgingStages: ["PRELIMINARY"],
                preliminaryAdvances: 1,
                categoryFinalAdvances: 1,
                shareCategoryReviews: false,
                showJudgeNames: false,
                status: "REGISTRATION",
                hasEntries: scenario.hasEntries,
                hasJudgingBeenDone: false,
                readyForJudging: false,
              },
              profile: { id: "organizer-1", roles: [], organizations: [{ id: "org", roles: ["ORGANIZER"] }] },
              ownEntryIds: [],
              ownEntriesLoading: false,
              onBack: () => {},
              onEdit: () => {},
              onStatusChange: async () => {},
              refreshSession: async () => {},
            },
          }),
        ),
      ),
    )

    assert.equal(view.getByRole("button", { name: "Start dømming" }).disabled, true)
    assert.ok(view.getByText("Opprett minst én flight og plasser alle bidrag i en flight før dømming starter."))
  })
}
