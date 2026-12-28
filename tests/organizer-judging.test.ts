// @vitest-environment node

import assert from "node:assert/strict"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { Window } from "happy-dom"
import { createElement } from "react"
import type { ReactElement, ReactNode } from "react"
import { MemoryRouter, useLocation } from "react-router"
import { afterAll, afterEach, beforeAll, test, vi } from "vitest"

import { readCatalog } from "../scripts/message-catalogs.mjs"
import type { JudgingWorkspace } from "../src/types"

const dom = new Window({ url: "http://localhost" })
Object.defineProperty(globalThis, "window", { value: dom, configurable: true })
Object.defineProperty(globalThis, "document", { value: dom.document, configurable: true, writable: true })
globalThis.localStorage = dom.localStorage
Object.defineProperty(globalThis, "navigator", { value: dom.navigator, configurable: true })
for (const name of [
  "HTMLElement",
  "HTMLInputElement",
  "HTMLSelectElement",
  "HTMLTextAreaElement",
  "MutationObserver",
  "FormData",
  "Event",
] as const) {
  Object.defineProperty(globalThis, name, { value: dom[name], configurable: true })
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true
// The dialog methods need the element as their `this` value.
// oxlint-disable-next-line frontend-style/arrow-functions
dom.HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
// oxlint-disable-next-line frontend-style/arrow-functions
dom.HTMLDialogElement.prototype.close = function () {
  this.open = false
}

let OrganizerJudging: typeof import("../src/features/judging/OrganizerJudging.tsx").OrganizerJudging
let parseJudgingStage: typeof import("../src/features/judging/RoundEditor.tsx").parseJudgingStage
let act: typeof import("@testing-library/react").act
let render: typeof import("@testing-library/react").render
let cleanup: typeof import("@testing-library/react").cleanup
let waitFor: typeof import("@testing-library/react").waitFor
let within: typeof import("@testing-library/react").within
let userEvent: typeof import("@testing-library/user-event").default
let setLanguage: typeof import("../src/i18n/language.ts").setLanguage
let CompetitionResults: typeof import("../src/features/results/CompetitionResults.tsx").CompetitionResults
const withQueryClient = (child: ReactNode): ReactElement =>
  createElement(
    QueryClientProvider,
    { client: new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } }) },
    child,
  )
const originalFetch = globalThis.fetch

beforeAll(async () => {
  ;({ act, render, cleanup, waitFor, within } = await import("@testing-library/react"))
  ;({ default: userEvent } = await import("@testing-library/user-event"))
  const { installMessages } = await import("../src/i18n/messages.ts")
  for (const language of ["en", "nb"] as const) installMessages(language, await readCatalog(language))
  ;({ setLanguage } = await import("../src/i18n/language.ts"))
  setLanguage("nb")
  ;({ OrganizerJudging } = await import("../src/features/judging/OrganizerJudging.tsx"))
  ;({ parseJudgingStage } = await import("../src/features/judging/RoundEditor.tsx"))
  ;({ CompetitionResults } = await import("../src/features/results/CompetitionResults.tsx"))
})

afterEach(() => {
  cleanup()
  globalThis.fetch = originalFetch
})

afterAll(async () => {
  await dom.happyDOM.close()
})

test("rejects an invalid judging stage value", () => {
  assert.equal(parseJudgingStage("INVALID_STAGE"), undefined)
  assert.equal(parseJudgingStage("CATEGORY_FINAL"), "CATEGORY_FINAL")
})

const fixture = (): JudgingWorkspace => ({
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
        styleId: "style-1",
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
      panelJudgeIds: [],
      panelManaged: false,
    },
  ],
  disqualificationAllowed: true,
})

type WriteBody = Record<string, unknown>
type WriteRecord = { path: string; method: string; body: WriteBody; csrf: string | null }
const renderWorkspace = (
  workspace: JudgingWorkspace,
  onWrite: (request: {
    path: string
    method: string
    body: WriteBody
    workspace: JudgingWorkspace
    json: (body: unknown, status?: number) => Response
  }) => Response,
  refreshSession: () => Promise<void> = async () => {},
) => {
  const writes: WriteRecord[] = []
  let reads = 0
  globalThis.fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const path = new URL(request.url).pathname
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })
    if (path === "/api/v1/auth/csrf") return json({ headerName: "X-CSRF-TOKEN", token: "test-token" })
    if (path === "/api/v1/competitions/competition-1/judging" && request.method === "GET") {
      reads++
      return json(workspace)
    }
    if (request.method !== "GET") {
      const body = request.body ? await request.json() : {}
      writes.push({ path, method: request.method, body, csrf: request.headers.get("X-CSRF-TOKEN") })
      return onWrite({ path, method: request.method, body: body as WriteBody, workspace, json })
    }
    throw new Error(`Unexpected request: ${request.method} ${path}`)
  }
  const view = render(
    withQueryClient(
      createElement(OrganizerJudging, {
        competitionId: "competition-1",
        versions: [],
        competition: {
          id: "competition-1",
          name: "Competition",
          status: "PLANNING",
          openToAllBrewers: true,
          styleVersions: [],
          coOrganizerIds: [],
          judgingStages: ["PRELIMINARY"],
          preliminaryAdvances: 1,
          categoryFinalAdvances: 1,
          shareCategoryReviews: false,
          showJudgeNames: false,
          hasEntries: true,
          hasJudgingBeenDone: false,
          readyForJudging: false,
        },
        refreshSession,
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
      assert.ok(typeof body.name === "string")
      assert.ok(Array.isArray(body.judgeIds) && body.judgeIds.every((id) => typeof id === "string"))
      const panel = { id: "panel-1", name: body.name, judgeIds: body.judgeIds }
      workspace.panels.push(panel)
      return json(panel, 201)
    }
    const round = workspace.rounds.find((item) => path === `${base}/rounds/${item.id}/panel`)
    const panel = workspace.panels.find((item) => item.id === body.panelId)
    assert.ok(round)
    assert.ok(panel)
    round.panelId = panel.id
    round.panelJudgeIds = panel.judgeIds
    round.panelManaged = true
    for (const entry of workspace.entries.filter((item) => round.entryIds.includes(item.id))) {
      entry.assignments = panel.judgeIds.map((id) => {
        const judge = workspace.judges.find((item) => item.id === id)
        assert.ok(judge)
        return {
          id: `${entry.id}-${id}`,
          judge,
          ineligible: false,
          round: { id: round.id, name: round.name, siteName: "Flight 1", stage: round.stage, closed: round.closed },
        }
      })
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
    const details = view.getByText(new RegExp(`${name} ·`)).closest("details")
    assert.ok(details)
    const flight = within(details)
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
      {
        path: `${base}/panels`,
        method: "POST",
        body: { siteId: "site-1", name: "Panel Nord", judgeIds: ["judge-1", "judge-4"] },
      },
      { path: `${base}/rounds/round-1/panel`, method: "PUT", body: { panelId: "panel-1" } },
      { path: `${base}/rounds/round-2/panel`, method: "PUT", body: { panelId: "panel-1" } },
    ],
  )
  assert.ok(writes.every(({ csrf }) => csrf === "test-token"))
  assert.equal(view.getAllByText("Habil dommer", { selector: "p.font-semibold" }).length, 3)
})

test("creates a panel without a selected site when none exists, then edits and deletes a panel", async () => {
  const workspace = fixture()
  workspace.sites = []
  const base = "/api/v1/competitions/competition-1/judging"
  const { view, writes } = renderWorkspace(workspace, ({ path, method, body, workspace: data, json }) => {
    if (path === `${base}/panels` && method === "POST") {
      assert.ok(typeof body.name === "string")
      assert.ok(Array.isArray(body.judgeIds) && body.judgeIds.every((id) => typeof id === "string"))
      const site = { id: "site-auto", name: "Lys", versionId: "version-1", categoryNumber: 1, judgeIds: body.judgeIds }
      const panel = { id: "panel-1", name: body.name, judgeIds: body.judgeIds, siteId: site.id }
      data.sites.push(site)
      data.panels.push(panel)
      return json(panel, 201)
    }
    if (path === `${base}/panels/panel-1` && method === "PUT") {
      Object.assign(data.panels[0], body)
      return json(data.panels[0])
    }
    if (path === `${base}/panels/panel-1` && method === "DELETE") {
      data.panels = []
      return new Response(null, { status: 204 })
    }
    throw new Error(`Unexpected request: ${method} ${path}`)
  })
  const user = userEvent.setup()

  await user.click(await view.findByRole("button", { name: "Opprett dommerpanel" }))
  const createDialog = within(view.getByRole("dialog", { name: "Opprett dommerpanel" }))
  assert.ok(createDialog.getByText("Et dømmested opprettes automatisk og kobles til panelet."))
  await user.type(createDialog.getByRole("textbox", { name: /Panelnavn/ }), "Panel Nord")
  await user.click(createDialog.getByRole("checkbox", { name: "Habil dommer" }))
  await user.click(createDialog.getByRole("checkbox", { name: "Andre habile dommer" }))
  await user.click(createDialog.getByRole("button", { name: "Lagre" }))
  await view.findByText("Dommerpanelet er opprettet.")
  assert.deepEqual(writes[0].body, { name: "Panel Nord", judgeIds: ["judge-1", "judge-4"] })
  assert.ok(view.getAllByText(/Lys · kategori 1/).length > 0)

  await user.click(view.getByRole("button", { name: "Rediger dommerpanel" }))
  const editDialog = within(view.getByRole("dialog", { name: "Rediger dommerpanel" }))
  const name = editDialog.getByRole("textbox", { name: /Panelnavn/ })
  await user.clear(name)
  await user.type(name, "Panel Sør")
  await user.click(editDialog.getByRole("button", { name: "Fjern alle valg" }))
  await user.click(editDialog.getByRole("checkbox", { name: "Habil dommer" }))
  await user.click(editDialog.getByRole("checkbox", { name: "Andre habile dommer" }))
  await user.click(editDialog.getByRole("button", { name: "Lagre" }))
  await view.findByText("Dommerpanelet er oppdatert.")
  assert.deepEqual(writes[1], {
    path: `${base}/panels/panel-1`,
    method: "PUT",
    body: { siteId: "site-auto", name: "Panel Sør", judgeIds: ["judge-1", "judge-4"] },
    csrf: "test-token",
  })

  await user.click(view.getByRole("button", { name: "Slett dommerpanel" }))
  const deleteDialog = within(view.getByRole("dialog", { name: "Slett dommerpanel" }))
  assert.ok(deleteDialog.getByText("Vil du slette dommerpanelet Panel Sør?"))
  await user.click(deleteDialog.getByRole("button", { name: "Slett dommerpanel" }))
  await view.findByText("Dommerpanelet er slettet.")
  assert.deepEqual(writes[2], {
    path: `${base}/panels/panel-1`,
    method: "DELETE",
    body: {},
    csrf: "test-token",
  })
  assert.ok(view.getByText("Ingen navngitte dommerpaneler er opprettet."))
})

test("requires a reason and records a disqualification before rounds are created", async () => {
  const workspace = fixture()
  workspace.rounds = []
  const { view, writes } = renderWorkspace(workspace, ({ path, body, workspace: data, json }) => {
    assert.equal(path, "/api/v1/competitions/competition-1/judging/entries/entry-1/disqualification")
    assert.ok(typeof body.comment === "string")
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
  assert.ok(round)
  assert.match(round.textContent, /Diskvalifisert: Feil merking/)
  await userEvent.setup().click(view.getByText("Alle bidrag i konkurransen"))
  assert.equal(view.queryByRole("button", { name: "Diskvalifiser bidrag" }), null)
})

for (const [status, message, shouldRefreshSession] of [
  [401, "Du har ikke lenger tilgang til å gjøre denne endringen.", true],
  [403, "Du har ikke lenger tilgang til å gjøre denne endringen.", true],
  [404, "Innholdet finnes ikke lenger. Lukk skjemaet og last inn siden på nytt.", false],
  [409, /^Flighten kan være lukket, en valgt dommer kan være inhabil/, false],
] as const) {
  test(`handles HTTP ${status} when assigning a judging panel`, async () => {
    const workspace = fixture()
    workspace.panels.push({ id: "panel-1", name: "Panel Nord", judgeIds: ["judge-1", "judge-4"] })
    const refreshSession = vi.fn(async () => {
      if (status === 403) throw new Error("Could not refresh session")
    })
    const { view, writes, reads } = renderWorkspace(workspace, ({ json }) => json({}, status), refreshSession)
    const user = userEvent.setup()
    await user.click(await view.findByRole("button", { name: "Tildel dommerpanel" }))
    const dialog = view.getByRole("dialog", { name: "Tildel dommerpanel" })
    await user.selectOptions(within(dialog).getByRole("combobox"), "panel-1")
    const readsBeforeSave = reads()
    await user.click(within(dialog).getByRole("button", { name: "Lagre" }))
    const alert = await within(dialog).findByRole("alert")
    if (typeof message === "string") assert.equal(alert.textContent, message)
    else assert.match(alert.textContent, message)
    if (shouldRefreshSession) {
      assert.equal(reads(), readsBeforeSave)
    } else {
      await waitFor(() => assert.equal(reads(), readsBeforeSave + 1))
    }
    assert.equal(refreshSession.mock.calls.length, shouldRefreshSession ? 1 : 0)
    assert.equal(writes.length, 1)
    assert.ok(view.getByRole("dialog", { name: "Tildel dommerpanel" }))
    assert.equal(view.queryByText("Dommerpanelet er lagret."), null)
  })
}

test("sends the selected language on generated API requests", async () => {
  const { csrf } = await import("../src/api/generated/index.ts")
  const received: Array<string | null> = []
  globalThis.fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init)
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

const publishedJudgeSheet = () => {
  const criterion = { score: 4, description: "Comment" }
  return {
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
}

test("published reviews expand below their entry and PDF links use the selected language", async () => {
  const { CompetitionResults } = await import("../src/features/results/CompetitionResults.tsx")
  const sheet = publishedJudgeSheet()
  const entry = {
    entryId: "entry-1",
    name: "Entry",
    rank: 1,
    averageScore: 16,
    reviewCount: 1,
    style: { categoryNumber: 1, code: "A", name: "Lager" },
  }
  const peer = { ...entry, entryId: "entry-2", name: "Shared entry", rank: 2 }
  const privateEntry = { ...entry, entryId: "entry-3", name: "Private entry", rank: 3 }
  const entries = [entry, peer, privateEntry]
  const myResults = [{ result: entry, reviews: [{ score: 16, sheet }] }]
  const categoryReviews = [{ result: peer, reviews: [{ score: 15, feedback: "Shared feedback" }] }]
  const result = {
    publishedAt: "2026-11-25T12:00:00Z",
    results: entries,
    unscoredEntries: 0,
    hasJudgeSheets: true,
    ownEntryIds: [entry.entryId],
    publishedRounds: [{ id: "final-1", name: "Final", results: entries, myResults, categoryReviews }],
  }
  globalThis.fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const path = new URL(request.url).pathname
    const json = (body: unknown) =>
      new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } })
    if (path.endsWith("/results")) return json(result)
    if (path.endsWith("/results/preview"))
      return json({ results: [], unscoredEntries: 0, pendingReviews: 0, rounds: [] })
    throw new Error(`Unexpected request: ${request.method} ${request.url}`)
  }
  try {
    setLanguage("en")
    const view = render(
      withQueryClient(
        createElement(CompetitionResults, {
          competitionId: "competition-1",
          canPublish: true,
          refreshSession: async () => {},
        }),
      ),
    )
    const flight = (await view.findByText("Final", { selector: "summary" })).closest("details")
    assert.ok(flight)
    const user = userEvent.setup()
    const summary = flight.querySelector("summary")
    assert.ok(summary)
    await user.click(summary)
    const ownRow = view
      .getAllByText("Your entry")
      .map((node) => node.closest("tr"))
      .find((row) => row?.closest("table"))
    const peerRow = view.getByRole("rowheader", { name: "Shared entry" }).closest("tr")
    const privateRow = view.getByRole("rowheader", { name: "Private entry" }).closest("tr")
    assert.ok(ownRow)
    assert.ok(peerRow)
    assert.ok(privateRow)
    const ownButton = within(ownRow).getByRole("button", { name: "1 · Reviews for Entry" })
    const peerButton = within(peerRow).getByRole("button", { name: "1 · Reviews for Shared entry" })
    assert.match(ownButton.textContent, /^1\s*▾$/)
    assert.equal(within(privateRow).queryByRole("button"), null)
    assert.equal(within(privateRow).getAllByRole("cell").at(-1)?.textContent, "1")
    assert.equal(ownRow.nextElementSibling, peerRow)
    assert.equal(peerRow.nextElementSibling, privateRow)
    assert.equal(ownButton.getAttribute("aria-expanded"), "false")
    await user.click(ownButton)
    assert.equal(ownButton.getAttribute("aria-expanded"), "true")
    assert.match(ownButton.textContent, /^1\s*▴$/)
    assert.equal(peerButton.getAttribute("aria-expanded"), "false")
    const ownDetails = ownRow.nextElementSibling
    assert.ok(ownDetails instanceof HTMLElement)
    assert.equal(ownDetails.id, ownButton.getAttribute("aria-controls"))
    const own = within(ownDetails).getByRole("link", { name: /download judging sheet/i })
    await user.click(ownButton)
    assert.equal(ownButton.getAttribute("aria-expanded"), "false")
    assert.equal(ownRow.nextElementSibling, peerRow)
    await user.click(peerButton)
    assert.equal(peerButton.getAttribute("aria-expanded"), "true")
    const peerDetails = peerRow.nextElementSibling
    assert.ok(peerDetails instanceof HTMLElement)
    assert.ok(within(peerDetails).getByText("Shared feedback"))
    assert.equal(within(peerDetails).queryByRole("link"), null)
    const showAll = within(flight).getByRole("button", { name: "Show all reviews" }) as HTMLButtonElement
    const hideAll = within(flight).getByRole("button", { name: "Hide all reviews" }) as HTMLButtonElement
    await user.click(showAll)
    assert.equal(ownButton.getAttribute("aria-expanded"), "true")
    assert.equal(peerButton.getAttribute("aria-expanded"), "true")
    assert.equal(showAll.disabled, true)
    await user.click(hideAll)
    assert.equal(ownRow.nextElementSibling, peerRow)
    assert.equal(peerRow.nextElementSibling, privateRow)
    assert.equal(hideAll.disabled, true)
    const all = view.getByRole("link", { name: /download all judging sheets/i })
    await view.findByRole("button", { name: "Refresh results" })
    assert.equal(view.queryByRole("heading", { name: "Preview" }), null)
    assert.equal(view.getAllByRole("table").length, 1)
    assert.equal(
      own.getAttribute("href"),
      "/api/v1/competitions/competition-1/results/entry-1/judge-sheets.pdf?lang=en&roundId=final-1",
    )
    assert.equal(all.getAttribute("href"), "/api/v1/competitions/competition-1/results/judge-sheets.pdf?lang=en")
  } finally {
    setLanguage("nb")
  }
})

test("organisers can download the published competition report as PDF and CSV", async () => {
  const results = [
    {
      entryId: "e1",
      rank: 1,
      name: "Sommerøl",
      breweryName: "Bryggeri A",
      style: { categoryNumber: 1, code: "A", name: "Lager" },
      averageScore: 42.5,
      reviewCount: 3,
    },
  ]
  globalThis.fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)
    const path = url.pathname
    const body = path.endsWith("/results/page")
      ? { items: results, page: 0, size: 25, totalItems: results.length, totalPages: 1 }
      : path.endsWith("/preview")
        ? { results: [], unscoredEntries: 0, pendingReviews: 0, rounds: [] }
        : {
            publishedAt: "2026-11-25T12:00:00Z",
            results: [],
            unscoredEntries: 0,
            publishedRounds: [
              {
                id: "final-1",
                name: "Finale",
                results,
                myResults: [],
                categoryReviews: [],
                resultCount: results.length,
              },
            ],
          }
    return new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } })
  }
  const view = render(
    withQueryClient(
      createElement(CompetitionResults, {
        competitionId: "competition-1",
        canPublish: true,
        refreshSession: async () => {},
      }),
    ),
  )
  const pdf = await view.findByRole("link", { name: "Last ned PDF-rapport" })
  assert.equal(pdf.getAttribute("href"), "/api/v1/competitions/competition-1/results/report.pdf")
  const csv = view.getByRole("link", { name: "Last ned Excel-rapport (CSV)" })
  assert.equal(csv.getAttribute("href"), "/api/v1/competitions/competition-1/results/report.csv")
})

test("style links work with either URL key and new selections use a fixed key", async () => {
  const { StyleGuidelines } = await import("../src/features/style-guidelines/StyleGuidelines.tsx")
  const version = { id: "version-1", label: "2025" }
  const guideline = { id: "guideline-1", name: "Testsamling", beverageType: "BEER", versions: [version] }
  const catalog = {
    ...version,
    categories: [
      {
        number: 1,
        name: "Lager",
        styles: [
          { code: "A", name: "Stil A" },
          { code: "B", name: "Stil B" },
        ],
      },
    ],
  }
  globalThis.fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const path = new URL(request.url).pathname
    const body = path.endsWith("/versions/version-1")
      ? catalog
      : path.endsWith("/guideline-1")
        ? guideline
        : [guideline]
    return new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } })
  }
  const CurrentSearch = () => createElement("span", { "data-testid": "search" }, useLocation().search)
  try {
    for (const [language, link] of [
      ["nb", "style=1-A"],
      ["en", "stil=1-A"],
      ["en", "stil=1-A&style=1-B"],
    ] as const) {
      setLanguage(language)
      const view = render(
        createElement(
          QueryClientProvider,
          { client: new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } }) },
          createElement(
            MemoryRouter,
            { initialEntries: [`/typedefinisjoner?samling=guideline-1&versjon=version-1&${link}`] },
            createElement(StyleGuidelines, { isAdmin: false, refreshSession: async () => {} }),
            createElement(CurrentSearch),
          ),
        ),
      )
      try {
        await view.findByRole("heading", { name: "Stil A" })
        await userEvent.setup().click(view.getByRole("button", { name: /Stil B/ }))
        await view.findByRole("heading", { name: "Stil B" })
        const search = new URLSearchParams(view.getByTestId("search").textContent)
        assert.equal(search.get("stil"), "1-B")
        assert.equal(search.has("style"), false)
        assert.equal(search.get("samling"), "guideline-1")
        assert.equal(search.get("versjon"), "version-1")
      } finally {
        view.unmount()
      }
    }
  } finally {
    setLanguage("nb")
  }
})

test("limits a collection to selected main categories and supports bulk selection", async () => {
  const { CompetitionEditor } = await import("../src/features/competitions/CompetitionEditor.tsx")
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
  globalThis.fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const path = new URL(request.url).pathname
    const json = (body: unknown) =>
      new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } })
    if (path === "/api/v1/style-guidelines") return json([guideline])
    if (path.endsWith("/guideline-1")) return json(guideline)
    if (path.endsWith("/versions/version-1")) return json({ categories })
    throw new Error(`Unexpected request: ${path}`)
  }
  const saved: import("../src/api/generated/types.gen").CompetitionWrite[] = []
  const view = render(
    createElement(
      QueryClientProvider,
      { client: new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } }) },
      createElement(CompetitionEditor, {
        competition: {
          id: "competition-1",
          name: "Testkonkurranse",
          status: "PLANNING",
          styleVersions: [
            {
              guidelineId: "guideline-1",
              guidelineName: "Testsamling",
              versionId: "version-1",
              versionLabel: "2025",
              categoryNumbers: [],
            },
          ],
          coOrganizerIds: [],
          judgingStages: ["PRELIMINARY"],
          preliminaryAdvances: 1,
          categoryFinalAdvances: 1,
          shareCategoryReviews: false,
          showJudgeNames: false,
          openToAllBrewers: true,
          hasEntries: false,
          hasJudgingBeenDone: false,
          readyForJudging: false,
        },
        onClose: () => {},
        onSave: async (body: import("../src/api/generated/types.gen").CompetitionWrite) => {
          saved.push(body)
        },
      }),
    ),
  )
  const user = userEvent.setup()
  const group = within(await view.findByRole("group", { name: "Hovedkategorier" }))
  const lager = group.getByRole("checkbox", { name: /Lager/ }) as HTMLInputElement
  const ale = group.getByRole("checkbox", { name: /Ale/ }) as HTMLInputElement
  assert.equal(lager.checked && ale.checked, true)
  const clearCategories = group.getByRole("button", { name: "Fjern alle valg" })
  await user.click(clearCategories)
  assert.equal(lager.checked || ale.checked, false)
  await user.click(group.getByRole("button", { name: "Velg alle" }))
  assert.equal(lager.checked && ale.checked, true)
  await user.click(ale)
  await user.type(view.getByRole("textbox", { name: /Konkurransenavn/ }), "Testkonkurranse")
  await user.click(view.getByRole("button", { name: "Lagre" }))
  await waitFor(() => assert.equal(saved.length, 1))
  assert.deepEqual(saved[0].styleCategorySelections, [{ versionId: "version-1", categoryNumbers: [1] }])
})

test("shows each flight once with published rankings and closed-flight reviews", async () => {
  const { CompetitionResults } = await import("../src/features/results/CompetitionResults.tsx")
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
  const firstFlight = {
    id: "qualification",
    name: "Lagerflight",
    stage: "PRELIMINARY",
    results: [finalists[0]],
    resultCount: 1,
  }
  const result = {
    publishedAt: "2026-11-25T12:00:00Z",
    results: finalists,
    unscoredEntries: 0,
    ownEntryIds: [finalists[0].entryId],
    publishedRounds: [
      firstFlight,
      { id: "final", name: "Samlet finale", stage, results: finalists, resultCount: finalists.length },
    ],
    closedRounds: [
      {
        roundId: firstFlight.id,
        roundName: firstFlight.name,
        stage: firstFlight.stage,
        results: [{ ...finalists[0], name: "Live entry" }],
        myResults: [{ result: finalists[0], reviews: [{ score: 45, feedback: "God balanse." }] }],
      },
      ...finalists.map((entry) => ({
        roundId: "final",
        roundName: "Samlet finale",
        stage,
        results: [entry],
        myResults:
          entry === finalists[0] ? [{ result: entry, reviews: [{ score: 44, feedback: "Finalebedømming." }] }] : [],
      })),
    ],
  }
  let metadataRequests = 0
  globalThis.fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const path = new URL(request.url).pathname
    if (path.endsWith("/results/page")) {
      return Response.json({ items: finalists, page: 0, size: 25, totalItems: finalists.length, totalPages: 1 })
    }
    metadataRequests++
    return new Response(JSON.stringify({ ...result, results: [] }), { headers: { "content-type": "application/json" } })
  }
  const view = render(
    withQueryClient(
      createElement(CompetitionResults, {
        competitionId: "competition-1",
        canPublish: false,
        refreshSession: async () => {},
      }),
    ),
  )
  const summary = await view.findByText("Samlet finale", { selector: "summary" })
  assert.equal(view.container.querySelectorAll("section > details").length, 3)
  const user = userEvent.setup()
  const firstSummary = view.getByText(/Lagerflight/, { selector: "summary" })
  const firstDetails = firstSummary.closest("details")
  const finalDetails = summary.closest("details")
  assert.ok(firstDetails)
  assert.ok(finalDetails)
  const showAll = view.getByRole("button", { name: "Vis alle flights" })
  const hideAll = view.getByRole("button", { name: "Skjul alle flights" })
  await user.click(showAll)
  assert.equal(firstDetails.open, true)
  assert.equal(finalDetails.open, true)
  await user.click(hideAll)
  assert.equal(firstDetails.open, false)
  assert.equal(finalDetails.open, false)
  assert.equal(metadataRequests, 1)
  assert.equal(view.queryByRole("status"), null)
  const showReviews = view.getAllByRole("button", { name: "Vis alle bedømminger" })[0]
  const hideReviews = view.getAllByRole("button", { name: "Skjul alle bedømminger" })[0] as HTMLButtonElement
  await user.click(showReviews)
  assert.equal(firstDetails.open, true)
  assert.equal(finalDetails.open, true)
  assert.ok(view.getAllByText("God balanse.").length >= 1)
  assert.ok(view.getAllByText("Finalebedømming.").length >= 1)
  await user.click(hideReviews)
  assert.equal(view.queryByText("God balanse."), null)
  assert.equal(view.queryByText("Finalebedømming."), null)
  assert.equal(hideReviews.disabled, true)
  assert.equal(metadataRequests, 1)
  await user.click(hideAll)
  await user.click(firstSummary)
  assert.equal(finalDetails.open, false)
  const qualifyingTable = within(view.getByRole("table", { name: /Lagerflight/ }))
  const qualifyingHeading = qualifyingTable.getByText("Eget bidrag").closest("th")
  assert.ok(qualifyingHeading)
  assert.match(qualifyingHeading.textContent ?? "", /Vinnerøl/)
  assert.equal(qualifyingTable.queryByRole("rowheader", { name: "Live entry" }), null)
  const reviews = qualifyingTable.getByRole("button", { name: "3 · Bedømminger for Vinnerøl" })
  await user.click(reviews)
  assert.ok(qualifyingTable.getAllByText("God balanse.").length >= 1)
  await user.click(summary)
  const rows = within(view.getByRole("table", { name: "Samlet finale" })).getAllByRole("row")
  assert.equal(rows.length, 3)
  assert.equal(within(rows[1]).getAllByRole("cell")[0].textContent, "1")
  assert.equal(within(rows[2]).getAllByRole("cell")[0].textContent, "2")
})

test("loads published round rankings from server pages and lets the user change page size", async () => {
  const { FlightResultsList } = await import("../src/features/results/FlightResultsList.tsx")
  const style = fixture().entries[0].style
  const roundId = "123e4567-e89b-12d3-a456-426614174000"
  const requests: URL[] = []
  globalThis.fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)
    requests.push(url)
    if (url.pathname.endsWith(`/results/rounds/${roundId}/page`)) {
      return Response.json({
        items: [{ entryId: "entry-1", rank: 1, name: "Sidevis vinner", style, averageScore: 45, reviewCount: 2 }],
        page: Number(url.searchParams.get("page")),
        size: Number(url.searchParams.get("size")),
        totalItems: 1,
        totalPages: 1,
      })
    }
    return Response.json({ headerName: "X-CSRF-TOKEN", token: "test-token" })
  }
  const view = render(
    createElement(
      QueryClientProvider,
      { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
      createElement(FlightResultsList, {
        competitionId: "competition-1",
        ownEntries: new Set<string>(),
        results: [{ id: roundId, name: "Finale", results: [], resultCount: 1, categoryReviews: [], myResults: [] }],
      }),
    ),
  )

  assert.equal(requests.length, 0, "closed round results should not be fetched before the user opens the round")
  await userEvent.setup().click(view.getByText("Finale", { selector: "summary" }))
  assert.ok(await view.findByText("Sidevis vinner"))
  assert.equal(requests[0].searchParams.get("size"), "10")
  const sizeControl = view.getByRole("button", { name: "Rader per side: 10" })
  const sizeWrapper = sizeControl.closest(".pagination-size-control")
  assert.ok(sizeWrapper)
  const pagination = sizeWrapper.closest("nav")
  assert.ok(pagination)
  assert.equal(pagination.firstElementChild, sizeWrapper)
  await userEvent.setup().click(sizeControl)
  const pageControls = sizeWrapper.nextElementSibling
  assert.ok(pageControls)
  assert.equal(pageControls.querySelector('[aria-label="Forrige"]'), view.getByRole("button", { name: "Forrige" }))
  assert.equal(pageControls.querySelector('[aria-label="Forrige"]'), view.getByRole("button", { name: "Forrige" }))
  assert.equal(pageControls.querySelector('[aria-label="Neste"]'), view.getByRole("button", { name: "Neste" }))
  assert.equal(pageControls.querySelector(":scope > span")?.textContent, "Side 1 av 1")
  await userEvent.setup().click(view.getByRole("button", { name: "25" }))
  await waitFor(() => assert.ok(requests.some((url) => url.searchParams.get("size") === "25")))
  assert.equal(requests.at(-1)?.searchParams.get("page"), "0")
})

test("retries loading a published round after a result page request fails", async () => {
  const { FlightResultsList } = await import("../src/features/results/FlightResultsList.tsx")
  const style = fixture().entries[0].style
  const roundId = "123e4567-e89b-12d3-a456-426614174000"
  let pageRequests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  globalThis.fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init)
    if (new URL(request.url).pathname.endsWith(`/results/rounds/${roundId}/page`)) {
      pageRequests++
      if (pageRequests === 1) return Response.json({ message: "Temporary failure" }, { status: 503 })
      return new Promise<Response>((resolve) => {
        resolveRetry = resolve
      })
    }
    return Response.json({ headerName: "X-CSRF-TOKEN", token: "test-token" })
  }
  const view = render(
    createElement(
      QueryClientProvider,
      { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
      createElement(FlightResultsList, {
        competitionId: "competition-1",
        ownEntries: new Set<string>(),
        results: [{ id: roundId, name: "Finale", results: [], resultCount: 1, categoryReviews: [], myResults: [] }],
      }),
    ),
  )

  const user = userEvent.setup()
  await user.click(view.getByText("Finale", { selector: "summary" }))
  await view.findByRole("button", { name: "Prøv igjen" })
  assert.equal(pageRequests, 1)

  const retryButton = view.getByRole("button", { name: "Prøv igjen" }) as HTMLButtonElement
  await user.click(retryButton)
  assert.equal(retryButton.disabled, true)
  const status = await view.findByRole("status")
  assert.match(status.textContent ?? "", /Laster resultatlisten/)
  assert.ok(status.querySelector(".animate-spin"))
  const resultPage = view.container.querySelector(".flight-result-page")
  assert.equal(resultPage?.getAttribute("aria-busy"), "true")
  assert.equal(pageRequests, 2)

  await user.click(retryButton)
  assert.equal(pageRequests, 2)

  resolveRetry?.(
    Response.json({
      items: [{ entryId: "entry-1", rank: 1, name: "Vinnerøl", style, averageScore: 45, reviewCount: 2 }],
      page: 0,
      size: 10,
      totalItems: 1,
      totalPages: 1,
    }),
  )
  assert.ok(await view.findByText("Vinnerøl"))
  assert.equal(resultPage?.getAttribute("aria-busy"), "false")
})

test("sends one published round search request after rapid typing", async () => {
  const { FlightResultsList } = await import("../src/features/results/FlightResultsList.tsx")
  const roundId = "123e4567-e89b-12d3-a456-426614174000"
  const requests: URL[] = []
  globalThis.fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)
    requests.push(url)
    if (url.pathname.endsWith(`/results/rounds/${roundId}/page`)) {
      return Response.json({ items: [], page: 0, size: 10, totalItems: 0, totalPages: 0 })
    }
    return Response.json({ headerName: "X-CSRF-TOKEN", token: "test-token" })
  }
  const view = render(
    createElement(
      QueryClientProvider,
      { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
      createElement(FlightResultsList, {
        competitionId: "competition-1",
        ownEntries: new Set<string>(),
        results: [{ id: roundId, name: "Finale", results: [], resultCount: 1, categoryReviews: [], myResults: [] }],
      }),
    ),
  )

  await userEvent.setup().click(view.getByText("Finale", { selector: "summary" }))
  await waitFor(() =>
    assert.equal(requests.filter((url) => url.pathname.endsWith(`/results/rounds/${roundId}/page`)).length, 1),
  )
  await userEvent.setup().type(view.getByRole("searchbox"), "pils")
  await waitFor(() => assert.ok(requests.some((url) => url.searchParams.get("search") === "pils")))
  await new Promise((resolve) => setTimeout(resolve, 350))

  assert.equal(
    requests.filter((url) => url.searchParams.get("search") !== null && url.searchParams.get("search") !== "").length,
    1,
  )
})

test("shows a distinct empty state when a published round search has no matches", async () => {
  const { FlightResultsList } = await import("../src/features/results/FlightResultsList.tsx")
  const roundId = "123e4567-e89b-12d3-a456-426614174000"
  const style = fixture().entries[0].style
  globalThis.fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)
    if (url.pathname.endsWith(`/results/rounds/${roundId}/page`)) {
      const search = url.searchParams.get("search") ?? ""
      return Response.json({
        items: search
          ? []
          : [{ entryId: "entry-1", rank: 1, name: "Vinnerøl", style, averageScore: 45, reviewCount: 2 }],
        page: 0,
        size: 10,
        totalItems: search ? 0 : 1,
        totalPages: search ? 0 : 1,
      })
    }
    return Response.json({ headerName: "X-CSRF-TOKEN", token: "test-token" })
  }
  const view = render(
    createElement(
      QueryClientProvider,
      { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
      createElement(FlightResultsList, {
        competitionId: "competition-1",
        ownEntries: new Set<string>(),
        results: [{ id: roundId, name: "Finale", results: [], resultCount: 1, categoryReviews: [], myResults: [] }],
      }),
    ),
  )

  await userEvent.setup().click(view.getByText("Finale", { selector: "summary" }))
  assert.ok(await view.findByText("Vinnerøl"))
  await userEvent.setup().type(view.getByRole("searchbox"), "ukjent")

  assert.ok(await view.findByText("Ingen flightresultater samsvarer med søket."))
  assert.equal(view.queryByText("Ingen resultater er klare for rangering ennå."), null)
})

test("sends one beer entry search request after rapid typing", async () => {
  const { BeerEntries } = await import("../src/features/competitions/BeerEntries.tsx")
  const requests: URL[] = []
  globalThis.fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)
    if (url.pathname.endsWith("/entries/page")) requests.push(url)
    return Response.json({ items: [], page: 0, size: 10, totalItems: 0, totalPages: 0 })
  }
  const view = render(
    withQueryClient(
      createElement(BeerEntries, {
        competition: {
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
        },
        refreshSession: async () => {},
      }),
    ),
  )

  await userEvent.setup().type(await view.findByRole("searchbox"), "lager")
  await waitFor(() => assert.ok(requests.some((url) => url.searchParams.get("search") === "lager")))
  await new Promise((resolve) => setTimeout(resolve, 350))

  assert.equal(requests.filter((url) => (url.searchParams.get("search") ?? "") !== "").length, 1)
})

test("shows an empty state when the beer entry search has no matches", async () => {
  const { BeerEntries } = await import("../src/features/competitions/BeerEntries.tsx")
  globalThis.fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)
    if (url.pathname.endsWith("/entries/page")) {
      const search = url.searchParams.get("search") ?? ""
      return Response.json({ items: [], page: 0, size: 10, totalItems: search ? 0 : 1, totalPages: search ? 0 : 1 })
    }
    return Response.json({ headerName: "X-CSRF-TOKEN", token: "test-token" })
  }
  const view = render(
    withQueryClient(
      createElement(BeerEntries, {
        competition: {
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
        },
        refreshSession: async () => {},
      }),
    ),
  )

  await userEvent.setup().type(await view.findByRole("searchbox"), "lager")

  assert.ok(await view.findByText("Ingen konkurransebidrag samsvarer med søket."))
  assert.equal(view.queryByText("Det er ingen bidrag i konkurransen ennå."), null)
})

test("sends one judge assignment search request after rapid typing", async () => {
  const { JudgeAssignments } = await import("../src/features/judging/JudgeAssignments.tsx")
  const requests: URL[] = []
  globalThis.fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)
    if (url.pathname.endsWith("/judge-assignments/page")) requests.push(url)
    return Response.json({ items: [], page: 0, size: 10, totalItems: 0, totalPages: 0 })
  }
  const view = render(
    withQueryClient(
      createElement(JudgeAssignments, {
        competitionId: "competition-1",
        competitionName: "Competition",
        refreshSession: async () => {},
      }),
    ),
  )

  await userEvent.setup().type(await view.findByRole("searchbox"), "lager")
  await waitFor(() => assert.ok(requests.some((url) => url.searchParams.get("search") === "lager")))
  await new Promise((resolve) => setTimeout(resolve, 350))

  assert.equal(requests.filter((url) => (url.searchParams.get("search") ?? "") !== "").length, 1)
})

test("shows an empty state when the judge assignment search has no matches", async () => {
  const { JudgeAssignments } = await import("../src/features/judging/JudgeAssignments.tsx")
  globalThis.fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)
    if (url.pathname.endsWith("/judge-assignments/page")) {
      const search = url.searchParams.get("search") ?? ""
      return Response.json({ items: [], page: 0, size: 10, totalItems: search ? 0 : 1, totalPages: search ? 0 : 1 })
    }
    return Response.json({ headerName: "X-CSRF-TOKEN", token: "test-token" })
  }
  const view = render(
    withQueryClient(
      createElement(JudgeAssignments, {
        competitionId: "competition-1",
        competitionName: "Competition",
        refreshSession: async () => {},
      }),
    ),
  )

  await userEvent.setup().type(await view.findByRole("searchbox"), "lager")

  assert.ok(await view.findByText("Ingen tildelte bidrag samsvarer med søket."))
  assert.equal(view.queryByText("Du har ingen tildelte bidrag i denne konkurransen."), null)
})

test("published flights keep the same rankings while sharing controls review rows and PDF links", async () => {
  const { CompetitionResults } = await import("../src/features/results/CompetitionResults.tsx")
  const style = fixture().entries[0].style
  const own = { entryId: "own", name: "Eget øl", style, averageScore: 44, reviewCount: 1, rank: 1 }
  const peer = { ...own, entryId: "peer", name: "Andres øl", rank: 2 }
  const review = (result: typeof own | undefined) => {
    assert.ok(result)
    return { result, reviews: [{ score: result.averageScore, sheet: publishedJudgeSheet() }] }
  }
  const rounds = [
    { id: "preliminary", name: "Lagerflight", stage: "PRELIMINARY", results: [own, peer] },
    {
      id: "final",
      name: "Samlet finale",
      stage: "OVERALL_FINAL",
      results: [
        { ...peer, rank: 1 },
        { ...own, rank: 2 },
      ],
    },
  ]
  for (const sharing of [false, true]) {
    const publishedRounds = rounds.map((round) => ({
      ...round,
      myResults: [review(round.results.find(({ entryId }) => entryId === own.entryId))],
      categoryReviews: sharing ? [review(round.results.find(({ entryId }) => entryId === peer.entryId))] : [],
    }))
    const result = {
      publishedAt: "2026-11-25T12:00:00Z",
      results: rounds[1].results,
      unscoredEntries: 0,
      ownEntryIds: [own.entryId],
      publishedRounds,
      closedRounds: publishedRounds.map(({ id, name, stage, results, myResults, categoryReviews }) => ({
        roundId: id,
        roundName: name,
        stage,
        results,
        myResults,
        categoryReviews,
      })),
    }
    globalThis.fetch = async () =>
      new Response(JSON.stringify(result), { headers: { "content-type": "application/json" } })
    const view = render(
      withQueryClient(
        createElement(CompetitionResults, {
          competitionId: "competition-1",
          canPublish: false,
          refreshSession: async () => {},
        }),
      ),
    )
    try {
      const user = userEvent.setup()
      await user.click(await view.findByRole("button", { name: "Vis alle flights" }))
      const tables = view.getAllByRole("table")
      assert.equal(tables.length, rounds.length)
      for (const [index, round] of rounds.entries()) {
        const table = within(tables[index])
        assert.match(table.getByRole("caption").textContent, new RegExp(`^${round.name}`))
        const rows = table.getAllByRole("rowheader").map((heading) => {
          const row = heading.closest("tr")
          assert.ok(row)
          return row
        })
        assert.deepEqual(
          rows.map((row) => Number(row.cells[0].textContent)),
          [1, 2],
        )
        assert.deepEqual(
          rows.map((row) => row.cells[1].textContent.replace("Eget bidrag", "")),
          round.results.map(({ name }) => name),
        )
        for (const [position, entry] of round.results.entries()) {
          const row = rows[position]
          const button = within(row).queryByRole("button")
          if (entry.entryId === peer.entryId && !sharing) {
            assert.equal(button, null)
            continue
          }
          assert.ok(button)
          await user.click(button)
          const details = row.nextElementSibling
          assert.ok(details instanceof HTMLElement)
          const link = within(details).getByRole("link")
          assert.equal(
            link.getAttribute("href"),
            `/api/v1/competitions/competition-1/results/${entry.entryId}/judge-sheets.pdf?lang=nb&roundId=${round.id}`,
          )
        }
        assert.equal(table.getAllByRole("link").length, sharing ? 2 : 1)
      }
    } finally {
      view.unmount()
    }
  }
})

test("hides the brewer's delete action after the registration deadline", async () => {
  const { BeerEntries } = await import("../src/features/competitions/BeerEntries.tsx")
  const entry = { ...fixture().entries[0], customFields: [] }
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ items: [entry], page: 0, size: 10, totalItems: 1, totalPages: 1 }), {
      headers: { "content-type": "application/json" },
    })
  const entries = (registrationDeadline: string | null) =>
    withQueryClient(
      createElement(BeerEntries, {
        competition: {
          id: "competition-1",
          name: "Competition",
          openToAllBrewers: true,
          status: "REGISTRATION",
          styleVersions: [],
          coOrganizerIds: [],
          judgingStages: [],
          preliminaryAdvances: 0,
          categoryFinalAdvances: 0,
          shareCategoryReviews: false,
          showJudgeNames: false,
          hasEntries: true,
          hasJudgingBeenDone: false,
          readyForJudging: false,
          registrationDeadline,
        },
        refreshSession: async () => {},
      }),
    )
  const view = render(entries(null))
  await view.findByRole("button", { name: "Slett påmelding" })
  view.rerender(entries("2000-01-01"))
  assert.ok(view.getByRole("heading", { name: entry.name }))
  assert.ok(view.getByText("Påmeldingsfristen er utløpt."))
  assert.equal(view.queryByRole("button", { name: "Slett påmelding" }), null)
})

test("updates the registration deadline when the Oslo date changes", async () => {
  const { BeerEntries } = await import("../src/features/competitions/BeerEntries.tsx")
  const entry = { ...fixture().entries[0], customFields: [] }
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ items: [entry], page: 0, size: 10, totalItems: 1, totalPages: 1 }), {
      headers: { "content-type": "application/json" },
    })
  const originalDate = globalThis.Date
  const originalSetInterval = window.setInterval
  const originalClearInterval = window.clearInterval
  let now = originalDate.parse("2026-12-07T22:59:59Z")
  let updateToday: (() => void) | undefined
  const MockDate = class extends originalDate {
    constructor(...args: unknown[]) {
      super(now)
      if (args.length) return Reflect.construct(originalDate, args, new.target)
    }

    static now = () => now
  }
  Object.defineProperty(globalThis, "Date", { value: MockDate, writable: true, configurable: true })
  Object.defineProperty(window, "setInterval", {
    configurable: true,
    writable: true,
    value: (callback: () => void, delay: number) => {
      assert.equal(delay, 60_000)
      updateToday = callback
      return 1
    },
  })
  window.clearInterval = () => {}

  let view
  try {
    view = render(
      withQueryClient(
        createElement(BeerEntries, {
          competition: {
            id: "competition-1",
            name: "Competition",
            openToAllBrewers: true,
            status: "REGISTRATION",
            styleVersions: [],
            coOrganizerIds: [],
            judgingStages: [],
            preliminaryAdvances: 0,
            categoryFinalAdvances: 0,
            shareCategoryReviews: false,
            showJudgeNames: false,
            hasEntries: true,
            hasJudgingBeenDone: false,
            readyForJudging: false,
            registrationDeadline: "2026-12-07",
          },
          refreshSession: async () => {},
        }),
      ),
    )
    await view.findByRole("heading", { name: entry.name })
    assert.equal(view.queryByText("Påmeldingsfristen er utløpt."), null)

    await act(async () => {
      now = originalDate.parse("2026-12-07T23:00:00Z")
      assert.ok(updateToday)
      updateToday()
    })

    assert.ok(view.getByText("Påmeldingsfristen er utløpt."))
    assert.equal(view.queryByRole("button", { name: "Slett påmelding" }), null)
  } finally {
    view?.unmount()
    globalThis.Date = originalDate
    window.setInterval = originalSetInterval
    window.clearInterval = originalClearInterval
  }
})

test("filters users by any selected role before search and pagination", async () => {
  const { UserTable } = await import("../src/features/admin/UserTable.tsx")
  const user = userEvent.setup()
  const users = (
    [
      ...Array.from({ length: 11 }, (_, index) => ["Brygger " + String(index).padStart(2, "0"), ["BREWER"]]),
      ["Dommer Alfa", ["JUDGE", "ORGANIZER"]],
      ["Dommer Beta", ["JUDGE"]],
      ["Arrangør", ["ORGANIZER"]],
      ["Uten rolle", []],
    ] as [string, ("BREWER" | "JUDGE" | "ORGANIZER")[]][]
  ).map(([displayName, roles], index) => ({
    id: String(index),
    displayName,
    roles: roles.includes("BREWER") ? ["BREWER" as const] : [],
    organizations: [
      {
        id: "org",
        name: "Org",
        organizationNumber: "123",
        roles: roles.filter((role): role is "JUDGE" | "ORGANIZER" => role !== "BREWER"),
      },
    ],
    judgeQualifications: [],
    judgeActive: true,
    locked: false,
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
  }))
  const view = render(
    createElement(
      MemoryRouter,
      null,
      createElement(UserTable, {
        users,
        currentUserId: "0",
        onEdit: () => {},
        onDelete: () => {},
        onToggleJudgeActive: () => {},
      }),
    ),
  )
  const visibleNames = () =>
    Array.from(view.container.querySelectorAll("tbody:last-child tr td:first-child"), (cell) => cell.textContent)

  await user.click(view.getByRole("button", { name: "Neste" }))
  assert.ok(visibleNames().includes("Uten rolle"))
  const filterButton = view.getByRole("button", { name: "Filtrer på rolle" })
  const heading = filterButton.closest("th")
  assert.ok(heading)
  const sortButton = within(heading).getByRole("button", { name: "Roller" })
  assert.equal(sortButton.nextElementSibling, filterButton)
  await user.click(filterButton)
  const controls = filterButton.getAttribute("aria-controls")
  assert.ok(controls)
  const filterElement = document.getElementById(controls)
  assert.ok(filterElement)
  const filter = within(filterElement)
  await user.click(filter.getByRole("button", { name: "Fjern alle valg" }))
  assert.equal(view.container.querySelectorAll("tbody:last-child tr td[colspan]").length, 1)
  await user.click(filter.getByRole("checkbox", { name: "Dommer" }))
  assert.deepEqual(visibleNames(), ["Dommer Alfa", "Dommer Beta"])
  await user.click(filter.getByRole("checkbox", { name: "Konkurransearrangør" }))
  assert.deepEqual(visibleNames(), ["Arrangør", "Dommer Alfa", "Dommer Beta"])
  const search = view.getByRole("searchbox")
  await user.type(search, "Beta")
  assert.deepEqual(visibleNames(), ["Dommer Beta"])
  await user.clear(search)
  await user.click(filter.getByRole("button", { name: "Velg alle" }))
  assert.deepEqual(visibleNames(), ["Arrangør", ...users.slice(0, 9).map(({ displayName }) => displayName)])
})

test("keeps user table filters, sorting and current page when cancelling or saving an edit", async () => {
  const { AdminUsers } = await import("../src/features/admin/AdminUsers.tsx")
  const user = userEvent.setup()
  const users = Array.from({ length: 14 }, (_, index) => {
    const number = String(index).padStart(2, "0")
    return {
      id: number,
      displayName: index === 0 ? "Gjest" : `Testbruker ${number}`,
      roles: index === 13 ? ["JUDGE"] : ["BREWER"],
      organizations: [],
      profile: {
        first_name: "Test",
        last_name: number,
        email: `test${number}@example.test`,
        address: "Testveien 1",
        zip: "0123",
        city: "Oslo",
        phone: "+47 999 99 999",
      },
    }
  })
  let loads = 0
  const requestedSizes: number[] = []
  globalThis.fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const path = new URL(request.url).pathname
    if (path === "/api/v1/auth/csrf") {
      return Response.json({ headerName: "X-CSRF-TOKEN", token: "test-token" })
    }
    if (request.method === "GET" && path === "/api/v1/admin/users/page") {
      loads++
      const search = new URL(request.url).searchParams
      const needle = search.get("search")?.toLowerCase() ?? ""
      const roles = search.get("roles")?.split(",").filter(Boolean) ?? []
      const sort = search.get("sort")
      const desc = search.get("direction") === "desc"
      const page = Number(search.get("page") ?? 0)
      const size = Number(search.get("size"))
      requestedSizes.push(size)
      const matching = users
        .filter((value) => {
          const matchesSearch = `${value.displayName} ${value.profile.email}`.toLowerCase().includes(needle)
          const matchesRole = roles.length === 0 || roles.some((role) => value.roles.includes(role))
          return matchesSearch && matchesRole
        })
        .sort((left, right) => {
          const result = String(sort === "email" ? left.profile.email : left.displayName).localeCompare(
            String(sort === "email" ? right.profile.email : right.displayName),
          )
          return desc ? -result : result
        })
      return Response.json({
        items: matching.slice(page * size, (page + 1) * size),
        page,
        size,
        totalItems: matching.length,
        totalPages: Math.ceil(matching.length / size),
      })
    }
    if (request.method === "PUT" && path === "/api/v1/admin/users/02") {
      users[2].profile = (await request.json()).profile
      return Response.json(users[2])
    }
    if (request.method === "PUT" && path === "/api/v1/admin/users/organizations/org/memberships")
      return new Response(null, { status: 204 })
    throw new Error(`Unexpected request: ${request.method} ${path}`)
  }
  const view = render(
    createElement(
      MemoryRouter,
      { initialEntries: ["/admin/users?size=7"] },
      createElement(AdminUsers, {
        currentUserId: "admin",
        refreshSession: async () => {},
        organizations: [{ id: "org", name: "Demo", roles: ["ADMIN"] }],
      }),
    ),
  )
  const table = await view.findByRole("table")
  assert.equal(requestedSizes[0], 10)
  assert.ok(view.getByRole("button", { name: "Rader per side: 10" }))
  await user.type(view.getByRole("searchbox"), "Testbruker")
  await waitFor(() => {
    assert.ok(
      !Array.from(table.querySelectorAll("tbody:last-child td:first-child"), (cell) => cell.textContent).includes(
        "Gjest",
      ),
    )
  })
  const sortButton = within(table).getByRole("button", { name: "Navn" })
  await user.click(sortButton)
  await user.click(within(table).getByRole("button", { name: "Filtrer på rolle" }))
  await user.click(within(table).getByRole("button", { name: "Fjern alle valg" }))
  await user.click(within(table).getByRole("checkbox", { name: "Brygger" }))
  await user.click(view.getByRole("button", { name: "Neste" }))

  const assertTableState = () => {
    const activeTable = view.getByRole("table")
    assert.equal((view.getByRole("searchbox") as HTMLInputElement).value, "Testbruker")
    assert.equal(
      within(activeTable).getByRole("button", { name: "Navn" }).closest("th")?.getAttribute("aria-sort"),
      "descending",
    )
    assert.ok((within(activeTable).getByRole("checkbox", { name: "Brygger" }) as HTMLInputElement).checked)
    assert.equal((within(activeTable).getByRole("checkbox", { name: "Dommer" }) as HTMLInputElement).checked, false)
    assert.deepEqual(
      Array.from(activeTable.querySelectorAll("tbody:last-child td:first-child"), (cell) => cell.textContent),
      ["Testbruker 02", "Testbruker 01"],
    )
  }
  const edit = () => user.click(view.getByRole("button", { name: "Rediger test02@example.test" }))

  assertTableState()
  await edit()
  assert.equal(view.queryByRole("table"), null)
  await user.click(view.getByRole("button", { name: "Avbryt" }))
  assertTableState()
  await edit()
  await user.type(view.getByRole("textbox", { name: /Adresse/ }), "A")
  await user.click(view.getByRole("button", { name: "Lagre endringer" }))
  await waitFor(assertTableState)
  assert.ok(loads > 1)
})

test("toggles a judge's active status from user administration", async () => {
  const { AdminUsers } = await import("../src/features/admin/AdminUsers.tsx")
  const user = userEvent.setup()
  const judge = {
    id: "judge-id",
    displayName: "Dommer",
    profile: {
      first_name: "Test",
      last_name: "Dommer",
      email: "judge@example.test",
      address: "Testveien 1",
      zip: "0123",
      city: "Oslo",
      phone: "+47 999 99 999",
    },
    roles: [],
    organizations: [{ id: "org", roles: ["JUDGE"] }],
    judgeQualifications: ["NORBRYGG"],
    judgeActive: true,
  }
  let updateBody: { active: boolean } | undefined
  globalThis.fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)
    if (url.pathname === "/api/v1/auth/csrf") {
      return Response.json({ headerName: "X-CSRF-TOKEN", token: "test-token" })
    }
    if (request.method === "GET" && url.pathname === "/api/v1/admin/users/page")
      return Response.json({ items: [judge], page: 0, size: 10, totalItems: 1, totalPages: 1 })
    if (request.method === "PUT" && url.pathname === "/api/v1/admin/users/judge-id/judge-active") {
      updateBody = await request.json()
      assert.ok(updateBody)
      judge.judgeActive = updateBody.active
      return new Response(null, { status: 204 })
    }
    throw new Error(`Unexpected request: ${request.method} ${url.pathname}`)
  }

  const view = render(
    createElement(
      MemoryRouter,
      null,
      createElement(AdminUsers, {
        currentUserId: "admin",
        refreshSession: async () => {},
        organizations: [{ id: "org", name: "Demo", roles: ["ADMIN"] }],
      }),
    ),
  )

  await user.click(await view.findByRole("button", { name: /Deaktiver dommer/ }))
  await view.findByRole("button", { name: /Aktiver dommer/ })
  assert.equal(updateBody?.active, false)
  assert.equal(judge.judgeActive, false)
  await user.click(view.getByRole("button", { name: /Aktiver dommer/ }))
  await view.findByRole("button", { name: /Deaktiver dommer/ })
  assert.equal(updateBody?.active, true)
  assert.equal(judge.judgeActive, true)
})

test("shows the general error page for an uncaught render error outside a route", async () => {
  const { AppErrorBoundary } = await import("../src/app/RouteError.tsx")
  const BrokenApp = () => {
    throw new Error("Simulated render failure")
  }
  const view = render(createElement(AppErrorBoundary, null, createElement(BrokenApp)), {
    onCaughtError: () => {},
  })
  assert.match(view.getByRole("alert").textContent, /Det oppstod en uventet feil/)
  assert.ok(view.getByRole("button", { name: "Prøv igjen" }))
  assert.equal(view.getByRole("link", { name: "Til forsiden" }).getAttribute("href"), "/")
  assert.equal(view.queryByText("Simulated render failure"), null)
})

test("ignores whitespace-only differences within style text, profiles and category names", async () => {
  const { StyleVersionChanges } = await import("../src/features/style-guidelines/StyleVersionChanges.tsx")
  const previous: import("../src/api/generated/types.gen").StyleCategoryData[] = [
    {
      number: 1,
      name: "Test kategori",
      styles: [
        {
          code: "S01",
          name: "Test stil",
          notes: "Lys   og klar",
          profile: { aroma: "Malt\nHumle" },
          entryFields: [{ id: "field", label: "Navn på stil", type: "TEXT", required: false }],
        },
      ],
    },
  ]
  const changedWhitespace: import("../src/api/generated/types.gen").StyleCategoryData[] = [
    {
      number: 2,
      name: "Test\n kategori ",
      styles: [
        {
          code: "S02",
          name: " Test stil ",
          notes: "Lys og klar\n",
          profile: { aroma: "Malt Humle" },
          entryFields: [{ id: "field", label: "Navn på   stil", type: "TEXT", required: false }],
        },
      ],
    },
  ]
  const view = render(
    createElement(StyleVersionChanges, {
      before: previous,
      after: changedWhitespace,
      positionalCodes: true,
    }),
  )
  assert.ok(view.getByText("Ingen endringer i kategorier eller stiler."))
  view.rerender(
    createElement(StyleVersionChanges, {
      before: previous,
      after: [
        {
          ...changedWhitespace[0],
          styles: [{ ...changedWhitespace[0].styles[0], notes: "Mørk og klar" }],
        },
      ],
      positionalCodes: true,
    }),
  )
  assert.ok(view.getByText(/Test\s+kategori\s+· Endret/))
})

test("treats a style with the same code and a new name as removed and added", async () => {
  const { StyleVersionChanges } = await import("../src/features/style-guidelines/StyleVersionChanges.tsx")
  const category = (styles: import("../src/api/generated/types.gen").BeerStyleData[]) => [
    { number: 4, name: "Lys Ale", styles },
  ]
  const view = render(
    createElement(StyleVersionChanges, {
      before: category([
        { code: "E", name: "California common/Steam beer", entryFields: [] },
        { code: "F", name: "Kölsch", entryFields: [] },
      ]),
      after: category([
        { code: "E", name: "Kölsch", entryFields: [] },
        { code: "F", name: "Irsk rød", entryFields: [] },
      ]),
      positionalCodes: false,
    }),
  )

  const categoryDetails = view.getByText(/4\. Lys Ale · Endret/).closest("details")
  assert.ok(categoryDetails)
  await act(async () => {
    categoryDetails.open = true
    categoryDetails.dispatchEvent(new Event("toggle"))
  })
  assert.ok(view.getByText(/4E · California common\/Steam beer · Fjernet/))
  const summaries = [...view.container.querySelectorAll("summary")].map((summary) => summary.textContent)
  assert.ok(summaries.includes("4F → 4E · Kölsch · Endret"))
  assert.ok(summaries.includes("4F · Irsk rød · Lagt til"))
  const kolschSummary = [...view.container.querySelectorAll("summary")].find(
    (summary) => summary.textContent === "4F → 4E · Kölsch · Endret",
  )
  assert.ok(kolschSummary)
  assert.equal(kolschSummary.querySelector("mark")?.className.includes("bg-danger-soft"), true)
  assert.equal(kolschSummary.querySelectorAll("mark")[1]?.className.includes("bg-success-soft"), true)
})

test("marks changed words and numbers without including whitespace or shared words", async () => {
  const { changedText } =
    (await import("../src/features/style-guidelines/styleTextDiff.ts")) as typeof import("../src/features/style-guidelines/styleTextDiff")
  const before = "Lys  malt. 1044–1050. Lite humle."
  const after = "Mørk malt. 1044–1055. Mer humle."
  const marks = (value: string, other: string) =>
    changedText(value, other)
      .filter(({ changed }) => changed)
      .map(({ text }) => text)
  assert.deepEqual(marks(before, after), ["Lys", "1050", "Lite"])
  assert.deepEqual(marks(after, before), ["Mørk", "1055", "Mer"])
  assert.deepEqual(marks("Lys\nmalt", " Lys malt "), [])
  assert.equal(
    changedText(before, after)
      .map(({ text }) => text)
      .join(""),
    before,
  )
})
