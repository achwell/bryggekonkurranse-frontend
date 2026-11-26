import assert from "node:assert/strict"
import { after, afterEach, before, test } from "node:test"

import { configureStore } from "@reduxjs/toolkit"
import { JSDOM } from "jsdom"
import { createElement } from "react"
import { Provider } from "react-redux"
import { createServer } from "vite"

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
    const catalog = await server.ssrLoadModule(`/src/i18n/${language}.ts`)
    installMessages(language, catalog[language])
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
  ],
  sites: [
    { id: "site-1", name: "Flight 1", versionId: "version-1", categoryNumber: 1, judgeIds: ["judge-1", "judge-2"] },
  ],
  historicalSites: [],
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

test("assigns an eligible judge and refreshes the round", async () => {
  const workspace = fixture()
  const { view, writes, reads } = renderWorkspace(workspace, ({ path, json }) => {
    assert.equal(path, "/api/v1/competitions/competition-1/judging")
    workspace.entries[0].assignments.push({
      id: "assignment-1",
      judge: workspace.judges[0],
      ineligible: false,
      round: { id: "round-1" },
    })
    return json({})
  })
  const user = userEvent.setup()
  await user.click(await view.findByRole("button", { name: "Tildel dommer" }))
  const dialog = view.getByRole("dialog", { name: "Tildel dommer" })
  const select = within(dialog).getByRole("combobox", { name: /Dommer/ })
  assert.deepEqual(
    [...select.options].map((option) => option.textContent),
    ["Velg dommer", "Habil dommer"],
  )
  await user.selectOptions(select, "judge-1")
  await user.click(within(dialog).getByRole("button", { name: "Tildel" }))
  await view.findByText("Dommeren er tildelt.")
  assert.deepEqual(writes, [
    {
      path: "/api/v1/competitions/competition-1/judging",
      method: "POST",
      body: { entryId: "entry-1", roundId: "round-1", judgeId: "judge-1" },
      csrf: "test-token",
    },
  ])
  assert.ok(reads() >= 2)
  assert.ok(view.getByText("Habil dommer", { selector: "p.font-semibold" }))
  assert.equal(view.queryByRole("button", { name: "Tildel dommer" }), null)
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

test("keeps the assignment dialog open and reloads the workspace on conflict", async () => {
  const { view, writes, reads } = renderWorkspace(fixture(), ({ json }) => json({}, 409))
  const user = userEvent.setup()
  await user.click(await view.findByRole("button", { name: "Tildel dommer" }))
  const dialog = view.getByRole("dialog", { name: "Tildel dommer" })
  await user.selectOptions(within(dialog).getByRole("combobox", { name: /Dommer/ }), "judge-1")
  await user.click(within(dialog).getByRole("button", { name: "Tildel" }))
  await within(dialog).findByRole("alert")
  await waitFor(() => assert.ok(reads() >= 2))
  assert.equal(writes.length, 1)
  assert.ok(view.getByRole("dialog", { name: "Tildel dommer" }))
  assert.equal(view.queryByText("Dommeren er tildelt."), null)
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
    if (path.endsWith("/results/preview")) return json({ results: [], unscoredEntries: 0, pendingReviews: 0 })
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
    assert.equal(
      own.getAttribute("href"),
      "/api/v1/competitions/competition-1/results/entry-1/judge-sheets.pdf?lang=en",
    )
    assert.equal(all.getAttribute("href"), "/api/v1/competitions/competition-1/results/judge-sheets.pdf?lang=en")
  } finally {
    setLanguage("nb")
  }
})
