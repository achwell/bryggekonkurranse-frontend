import assert from "node:assert/strict"
import { after, afterEach, before, test } from "node:test"

import { configureStore } from "@reduxjs/toolkit"
import { JSDOM } from "jsdom"
import { createElement } from "react"
import { Provider } from "react-redux"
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

let server
let OrganizerJudging
let authApi
let render
let cleanup
let waitFor
let within
let userEvent
let setLanguage
const originalFetch = globalThis.fetch

before(async () => {
  ;({ render, cleanup, waitFor, within } = await import("@testing-library/react"))
  ;({ default: userEvent } = await import("@testing-library/user-event"))
  server = await createServer({
    server: { middlewareMode: true, preTransformRequests: false, ws: false },
    appType: "custom",
  })
  const { installMessages } = await server.ssrLoadModule("/src/i18n/messages.ts")
  for (const language of ["en", "nb"]) {
    installMessages(language, await readCatalog(language))
  }
  ;({ setLanguage } = await server.ssrLoadModule("/src/i18n/language.ts"))
  setLanguage("nb")
  ;({ OrganizerJudging } = await server.ssrLoadModule("/src/features/judging/OrganizerJudging.tsx"))
  ;({ authApi } = await server.ssrLoadModule("/src/features/auth/sessionApi.ts"))
})

afterEach(() => {
  cleanup()
  globalThis.fetch = originalFetch
})

after(async () => {
  await server?.close()
  dom.window.close()
})

const fixture = () => ({
  judges: [
    { id: "judge-1", name: "Habil dommer" },
    { id: "judge-2", name: "Inhabil dommer" },
    { id: "judge-3", name: "Annet dømmested" },
    { id: "judge-4", name: "Andre habile dommer" },
  ],
  sites: [
    {
      id: "site-1",
      name: "Flight 1",
      versionId: "version-1",
      categoryNumber: 1,
      judgeIds: ["judge-1", "judge-2", "judge-4"],
    },
  ],
  historicalSites: [],
  panels: [],
  entries: [
    {
      id: "entry-1",
      name: "Testøl",
      style: {
        versionId: "version-1",
        categoryNumber: 1,
        categoryName: "Lys",
        code: "A",
        name: "Lager",
        guidelineName: "Norbrygg",
        versionLabel: "2025",
      },
      ineligibleJudgeIds: ["judge-2"],
      assignments: [],
    },
  ],
  rounds: [
    {
      id: "round-1",
      name: "Runde 1",
      siteId: "site-1",
      stage: "PRELIMINARY",
      closed: false,
      entryIds: ["entry-1"],
      ineligibleJudgeIds: [],
    },
  ],
  disqualificationAllowed: true,
})

const renderWorkspace = (workspace, onWrite) => {
  const writes = []
  let reads = 0
  globalThis.fetch = async (request) => {
    const path = new URL(request.url).pathname
    const json = (body, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })
    if (path === "/api/v1/auth/csrf") return json({ headerName: "X-CSRF-TOKEN", token: "test-token" })
    if (path === "/api/v1/competitions/competition-1/judging" && request.method === "GET") {
      reads++
      return json(workspace)
    }
    if (request.method !== "GET") {
      const body = await request.json()
      writes.push({ path, method: request.method, body, csrf: request.headers.get("X-CSRF-TOKEN") })
      return onWrite({ path, body, workspace, json })
    }
    throw new Error(`Unexpected request: ${request.method} ${path}`)
  }
  const store = configureStore({
    reducer: { [authApi.reducerPath]: authApi.reducer },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(authApi.middleware),
  })
  const view = render(
    createElement(
      Provider,
      { store },
      createElement(OrganizerJudging, {
        competitionId: "competition-1",
        versions: [],
        competition: { judgingStages: ["PRELIMINARY"] },
        refreshSession: async () => {},
      }),
    ),
  )
  return { view, writes, reads: () => reads }
}

test("creates a named panel in advance and assigns it to multiple flights", async () => {
  const workspace = fixture()
  workspace.entries.push(
    { ...workspace.entries[0], id: "entry-2", name: "Andre testøl", assignments: [] },
    { ...workspace.entries[0], id: "entry-3", name: "Tredje testøl", assignments: [] },
  )
  workspace.rounds[0].entryIds.push("entry-2")
  workspace.rounds.push({ ...workspace.rounds[0], id: "round-2", name: "Runde 2", entryIds: ["entry-3"] })
  workspace.panels.push({ id: "ineligible", name: "Inhabilt panel", judgeIds: ["judge-1", "judge-2"] })
  const base = "/api/v1/competitions/competition-1/judging"
  const { view, writes } = renderWorkspace(workspace, ({ path, body, json }) => {
    if (path === `${base}/panels`) {
      const panel = { id: "panel-1", ...body }
      workspace.panels.push(panel)
      return json(panel, 201)
    }
    const round = workspace.rounds.find((item) => path === `${base}/rounds/${item.id}/panel`)
    const panel = workspace.panels.find((item) => item.id === body.panelId)
    round.panelId = panel.id
    round.panelJudgeIds = panel.judgeIds
    for (const entry of workspace.entries.filter((item) => round.entryIds.includes(item.id))) {
      entry.assignments = panel.judgeIds.map((id) => ({
        id: `${entry.id}-${id}`,
        judge: workspace.judges.find((judge) => judge.id === id),
        ineligible: false,
        round: { id: round.id },
      }))
    }
    return new Response(null, { status: 204 })
  })
  const user = userEvent.setup()
  await user.click(await view.findByRole("button", { name: "Opprett dommerpanel" }))
  const createDialog = within(view.getByRole("dialog", { name: "Opprett dommerpanel" }))
  await user.type(createDialog.getByRole("textbox", { name: /Panelnavn/ }), "Panel Nord")
  await user.click(createDialog.getByRole("checkbox", { name: "Habil dommer" }))
  await user.click(createDialog.getByRole("button", { name: "Lagre" }))
  await createDialog.findByRole("alert")
  assert.equal(writes.length, 0)
  await user.click(createDialog.getByRole("checkbox", { name: "Andre habile dommer" }))
  await user.click(createDialog.getByRole("button", { name: "Lagre" }))
  await view.findByText("Dommerpanelet er opprettet.")
  for (const name of ["Runde 1", "Runde 2"]) {
    const flight = within(view.getByText(new RegExp(`${name} ·`)).closest("details"))
    await user.click(flight.getByRole("button", { name: "Tildel dommerpanel" }))
    const dialog = within(view.getByRole("dialog", { name: "Tildel dommerpanel" }))
    assert.deepEqual(
      dialog.getAllByRole("option").map((option) => option.textContent),
      ["Velg dommerpanel", "Panel Nord"],
    )
    await user.selectOptions(dialog.getByRole("combobox"), "panel-1")
    await user.click(dialog.getByRole("button", { name: "Lagre" }))
    await flight.findByRole("button", { name: "Bytt dommerpanel" })
    assert.ok(flight.getByText(/^Panel Nord ·/))
  }
  assert.deepEqual(
    writes.map(({ path, method, body }) => ({ path, method, body })),
    [
      { path: `${base}/panels`, method: "POST", body: { name: "Panel Nord", judgeIds: ["judge-1", "judge-4"] } },
      { path: `${base}/rounds/round-1/panel`, method: "PUT", body: { panelId: "panel-1" } },
      { path: `${base}/rounds/round-2/panel`, method: "PUT", body: { panelId: "panel-1" } },
    ],
  )
  assert.ok(writes.every(({ csrf }) => csrf === "test-token"))
  assert.equal(view.getAllByText("Habil dommer", { selector: "p.font-semibold" }).length, 3)
})

test("requires a reason and records a disqualification before rounds are created", async () => {
  const workspace = fixture()
  workspace.rounds = []
  const { view, writes } = renderWorkspace(workspace, ({ path, body, workspace: data, json }) => {
    assert.equal(path, "/api/v1/competitions/competition-1/judging/entries/entry-1/disqualification")
    data.entries[0].disqualificationComment = body.comment
    return json({})
  })
  const user = userEvent.setup()
  await user.click(await view.findByText("Alle bidrag i konkurransen"))
  await user.click(view.getByRole("button", { name: "Diskvalifiser bidrag" }))
  const dialog = view.getByRole("dialog", { name: "Diskvalifiser bidrag" })
  const reason = within(dialog).getByRole("textbox", { name: /Begrunnelse for diskvalifisering/ })
  await user.type(reason, "   ")
  await user.click(within(dialog).getByRole("button", { name: "Diskvalifiser bidrag" }))
  await waitFor(() => assert.equal(reason.getAttribute("aria-invalid"), "true"))
  assert.equal(writes.length, 0)
  await user.clear(reason)
  await user.type(reason, "Feil merking")
  await user.click(within(dialog).getByRole("button", { name: "Diskvalifiser bidrag" }))
  await view.findByText("Bidraget er diskvalifisert.")
  assert.deepEqual(writes, [
    {
      path: "/api/v1/competitions/competition-1/judging/entries/entry-1/disqualification",
      method: "PUT",
      body: { comment: "Feil merking" },
      csrf: "test-token",
    },
  ])
  assert.ok(view.getByText("Diskvalifisert: Feil merking"))
  assert.ok(view.getByRole("button", { name: "Ta inn bidrag igjen" }))
})

test("shows a disqualified entry in its round when organiser disqualification is locked", async () => {
  const workspace = fixture()
  workspace.disqualificationAllowed = false
  workspace.entries[0].disqualificationComment = "Feil merking"
  const { view } = renderWorkspace(workspace, () => {
    throw new Error("No write expected")
  })
  const round = (await view.findByText(/Runde 1 ·/)).closest("details")
  assert.match(round.textContent, /Diskvalifisert: Feil merking/)
  await userEvent.setup().click(view.getByText("Alle bidrag i konkurransen"))
  assert.equal(view.queryByRole("button", { name: "Diskvalifiser bidrag" }), null)
})

test("keeps the panel dialog open and reloads the workspace on conflict", async () => {
  const workspace = fixture()
  workspace.panels.push({ id: "panel-1", name: "Panel Nord", judgeIds: ["judge-1", "judge-4"] })
  const { view, writes, reads } = renderWorkspace(workspace, ({ json }) => json({}, 409))
  const user = userEvent.setup()
  await user.click(await view.findByRole("button", { name: "Tildel dommerpanel" }))
  const dialog = view.getByRole("dialog", { name: "Tildel dommerpanel" })
  await user.selectOptions(within(dialog).getByRole("combobox"), "panel-1")
  await user.click(within(dialog).getByRole("button", { name: "Lagre" }))
  await within(dialog).findByRole("alert")
  await waitFor(() => assert.ok(reads() >= 2))
  assert.equal(writes.length, 1)
  assert.ok(view.getByRole("dialog", { name: "Tildel dommerpanel" }))
  assert.equal(view.queryByText("Dommerpanelet er lagret."), null)
})

test("sends the selected language on generated API requests", async () => {
  const { csrf } = await server.ssrLoadModule("/src/api/generated/index.ts")
  const received = []
  globalThis.fetch = async (request) => {
    received.push(request.headers.get("Accept-Language"))
    return new Response(JSON.stringify({ headerName: "X-CSRF-TOKEN", token: "test-token" }), {
      headers: { "content-type": "application/json" },
    })
  }
  try {
    setLanguage("en")
    await csrf({ throwOnError: true })
    setLanguage("nb")
    await csrf({ throwOnError: true })
    assert.deepEqual(received, ["en-GB", "nb-NO"])
  } finally {
    setLanguage("nb")
  }
})

test("both PDF download links use the selected application language", async () => {
  const { CompetitionResults } = await server.ssrLoadModule("/src/features/results/CompetitionResults.tsx")
  const criterion = { score: 4, description: "Comment" }
  const sheet = {
    date: "2026-11-25",
    assessment: {
      qualification: "BJCP",
      container: "CAN",
      fill: "NORMAL",
      aroma: criterion,
      appearance: criterion,
      flavor: criterion,
      mouthfeel: criterion,
      color: "AMBER",
      clarity: "CLEAR",
      body: "MEDIUM",
      carbonation: "HIGH",
    },
  }
  const result = {
    publishedAt: "2026-11-25T12:00:00Z",
    results: [],
    unscoredEntries: 0,
    hasJudgeSheets: true,
    myResults: [
      {
        result: { entryId: "entry-1", name: "Entry", rank: 1, averageScore: 16 },
        reviews: [{ score: 16, sheet }],
      },
    ],
  }
  globalThis.fetch = async (request) => {
    const path = new URL(request.url).pathname
    const json = (body) => new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } })
    if (path.endsWith("/results")) return json(result)
    if (path.endsWith("/results/preview"))
      return json({ results: [], unscoredEntries: 0, pendingReviews: 0, rounds: [] })
    throw new Error(`Unexpected request: ${request.method} ${request.url}`)
  }
  try {
    setLanguage("en")
    const store = configureStore({
      reducer: { [authApi.reducerPath]: authApi.reducer },
      middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(authApi.middleware),
    })
    const view = render(
      createElement(
        Provider,
        { store },
        createElement(CompetitionResults, {
          competitionId: "competition-1",
          canPublish: true,
          refreshSession: async () => {},
        }),
      ),
    )
    const own = await view.findByRole("link", { name: /download judging sheet/i })
    const all = view.getByRole("link", { name: /download all judging sheets/i })
    await view.findByRole("button", { name: "Refresh results" })
    assert.equal(view.queryByRole("heading", { name: "Preview" }), null)
    assert.equal(view.queryByRole("table"), null)
    assert.equal(
      own.getAttribute("href"),
      "/api/v1/competitions/competition-1/results/entry-1/judge-sheets.pdf?lang=en",
    )
    assert.equal(all.getAttribute("href"), "/api/v1/competitions/competition-1/results/judge-sheets.pdf?lang=en")
  } finally {
    setLanguage("nb")
  }
})

test("limits a collection to selected main categories and supports bulk selection", async () => {
  const { CompetitionEditor } = await server.ssrLoadModule("/src/features/competitions/CompetitionEditor.tsx")
  const guideline = {
    id: "guideline-1",
    name: "Testsamling",
    isDefault: true,
    versions: [{ id: "version-1", label: "2025", isDefault: true }],
  }
  const categories = [
    { number: 1, name: "Lager" },
    { number: 2, name: "Ale" },
  ]
  globalThis.fetch = async (request) => {
    const path = new URL(request.url).pathname
    const json = (body) => new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } })
    if (path === "/api/v1/style-guidelines") return json([guideline])
    if (path.endsWith("/guideline-1")) return json(guideline)
    if (path.endsWith("/versions/version-1")) return json({ categories })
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
        onClose: () => {},
        onSave: async (body) => saved.push(body),
      }),
    ),
  )
  const user = userEvent.setup()
  const group = within(await view.findByRole("group", { name: "Hovedkategorier" }))
  const lager = group.getByRole("checkbox", { name: /Lager/ })
  const ale = group.getByRole("checkbox", { name: /Ale/ })
  assert.equal(lager.checked && ale.checked, true)
  await user.click(group.getByRole("button", { name: "Fjern alle valg" }))
  assert.equal(lager.checked || ale.checked, false)
  await user.click(group.getByRole("button", { name: "Velg alle" }))
  assert.equal(lager.checked && ale.checked, true)
  await user.click(ale)
  await user.type(view.getByRole("textbox", { name: /Konkurransenavn/ }), "Testkonkurranse")
  await user.click(view.getByRole("button", { name: "Lagre" }))
  await waitFor(() => assert.equal(saved.length, 1))
  assert.deepEqual(saved[0].styleCategorySelections, [{ versionId: "version-1", categoryNumbers: [1] }])
})

test("shows one overall final when both published and closed results are available", async () => {
  const { CompetitionResults } = await server.ssrLoadModule("/src/features/results/CompetitionResults.tsx")
  const style = fixture().entries[0].style
  const finalists = [
    { entryId: "entry-1", rank: 1, name: "Vinnerøl", style, averageScore: 45, reviewCount: 3 },
    {
      entryId: "entry-2",
      rank: 2,
      name: "Andreplass",
      style: { ...style, categoryNumber: 2 },
      averageScore: 42,
      reviewCount: 3,
    },
  ]
  const stage = "OVERALL_FINAL"
  const result = {
    publishedAt: "2026-11-25T12:00:00Z",
    results: finalists,
    unscoredEntries: 0,
    myResults: [],
    publishedRounds: [{ id: "final", name: "Samlet finale", stage, results: finalists }],
    closedRounds: finalists.map((entry) => ({
      roundId: "final",
      roundName: "Samlet finale",
      stage,
      results: [entry],
      myResults: [],
    })),
  }
  globalThis.fetch = async () =>
    new Response(JSON.stringify(result), { headers: { "content-type": "application/json" } })
  const store = configureStore({
    reducer: { [authApi.reducerPath]: authApi.reducer },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(authApi.middleware),
  })
  const view = render(
    createElement(
      Provider,
      { store },
      createElement(CompetitionResults, {
        competitionId: "competition-1",
        canPublish: false,
        refreshSession: async () => {},
      }),
    ),
  )
  const summary = await view.findByText("Samlet finale", { selector: "summary" })
  assert.equal(view.container.querySelectorAll("details").length, 1)
  const user = userEvent.setup()
  await user.click(summary)
  const rows = within(view.getByRole("table", { name: "Samlet finale" })).getAllByRole("row")
  assert.equal(rows.length, 3)
  assert.equal(within(rows[1]).getAllByRole("cell")[0].textContent, "1")
  assert.equal(within(rows[2]).getAllByRole("cell")[0].textContent, "2")
})
