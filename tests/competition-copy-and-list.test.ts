// @vitest-environment node

import assert from "node:assert/strict"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { Window } from "happy-dom"
import { createElement, useState } from "react"
import type { ReactNode } from "react"
import { Link, MemoryRouter, useLocation, useSearchParams } from "react-router"
import { afterAll, afterEach, beforeAll, test, vi } from "vitest"

import { readCatalog } from "../scripts/message-catalogs.mjs"

const dom = new Window({ url: "http://localhost" })
const originalMatchMedia = dom.matchMedia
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

const originalFetch = globalThis.fetch
let CompetitionEditor: typeof import("../src/features/competitions/CompetitionEditor").CompetitionEditor
let CompetitionTable: typeof import("../src/features/competitions/CompetitionTable").CompetitionTable
let CompetitionDetailView: typeof import("../src/features/competitions/CompetitionDetailView").CompetitionDetailView
let CompetitionPageContent: typeof import("../src/features/competitions/CompetitionPageContent").CompetitionPageContent
let useCompetitionListReturn: typeof import("../src/features/competitions/useCompetitionListReturn").useCompetitionListReturn
let useCompetitionPage: typeof import("../src/features/competitions/useCompetitionPage").useCompetitionPage
let filterJudgeAssignmentCompetitions: typeof import("../src/features/competitions/competitionPageModel").filterJudgeAssignmentCompetitions
let render: typeof import("@testing-library/react").render
let cleanup: typeof import("@testing-library/react").cleanup
let waitFor: typeof import("@testing-library/react").waitFor
let userEvent: typeof import("@testing-library/user-event").default
let setLanguage: typeof import("../src/i18n/language").setLanguage

beforeAll(async () => {
  ;({ render, cleanup, waitFor } = await import("@testing-library/react"))
  ;({ default: userEvent } = await import("@testing-library/user-event"))
  const { installMessages } = await import("../src/i18n/messages.ts")
  for (const language of ["en", "nb"] as const) installMessages(language, await readCatalog(language))
  ;({ setLanguage } = await import("../src/i18n/language.ts"))
  setLanguage("nb")
  ;({ CompetitionEditor } = await import("../src/features/competitions/CompetitionEditor.tsx"))
  ;({ CompetitionTable } = await import("../src/features/competitions/CompetitionTable.tsx"))
  ;({ CompetitionDetailView } = await import("../src/features/competitions/CompetitionDetailView.tsx"))
  ;({ CompetitionPageContent } = await import("../src/features/competitions/CompetitionPageContent.tsx"))
  ;({ useCompetitionListReturn } = await import("../src/features/competitions/useCompetitionListReturn.ts"))
  ;({ useCompetitionPage } = await import("../src/features/competitions/useCompetitionPage.ts"))
  ;({ filterJudgeAssignmentCompetitions } = await import("../src/features/competitions/competitionPageModel.ts"))
})

afterEach(() => {
  cleanup()
  globalThis.fetch = originalFetch
  Object.defineProperty(dom, "matchMedia", { value: originalMatchMedia, configurable: true, writable: true })
})

afterAll(async () => {
  await dom.happyDOM.close()
})

const withQueryClient = (child: ReactNode) =>
  createElement(
    QueryClientProvider,
    { client: new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } }) },
    child,
  )

const sourceCompetition: import("../src/api/generated/types.gen").CompetitionDetails = {
  openToAllBrewers: true,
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
  hasEntries: true,
  hasJudgingBeenDone: true,
  readyForJudging: true,
}
const competitionFixture = (
  overrides: Partial<import("../src/api/generated/types.gen").CompetitionDetails> &
    Pick<import("../src/api/generated/types.gen").CompetitionDetails, "id" | "name">,
): import("../src/api/generated/types.gen").CompetitionDetails => ({
  organizationId: null,
  openToAllBrewers: true,
  organizerId: null,
  eventDate: null,
  description: null,
  styleVersions: [],
  coOrganizerIds: [],
  judgingStages: ["PRELIMINARY"],
  preliminaryAdvances: 1,
  categoryFinalAdvances: 1,
  registrationDeadline: null,
  shareCategoryReviews: false,
  showJudgeNames: false,
  status: "PLANNING",
  hasEntries: false,
  hasJudgingBeenDone: false,
  readyForJudging: false,
  ...overrides,
})
const profileFixture: import("../src/api/generated/types.gen").Profile = {
  id: "organizer-1",
  name: "Organizer",
  roles: [],
  organizations: [],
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
  pictureSource: "NONE",
  customPictureAvailable: false,
  judgeQualifications: [],
}
const mediaQuery = (query: string): MediaQueryList => ({
  matches: query === "(max-width: 639px)",
  media: query,
  onchange: null,
  addListener: () => {},
  removeListener: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => true,
})
const requiredElement = <T extends Element>(element: T | null): T => {
  assert.ok(element)
  return element
}
const input = (element: HTMLElement): HTMLInputElement => element as HTMLInputElement
type ReadyModel = Extract<Parameters<typeof CompetitionPageContent>[0]["model"], { status: "ready" }>
const readyModel = (overrides: Partial<ReadyModel> = {}): ReadyModel => ({
  status: "ready",
  refetch: () => undefined,
  profile: profileFixture,
  refreshSession: async () => {},
  competitions: [],
  totalItems: 0,
  page: 0,
  totalPages: 0,
  isFetching: false,
  isError: false,
  view: { kind: "list" },
  ownEntriesLoading: false,
  ownEntriesError: false,
  retryOwnEntries: () => undefined,
  ...overrides,
})

test("copies competition settings and moves event and registration dates to the next year", async () => {
  globalThis.fetch = async (input) => {
    const url = input instanceof Request ? input.url : input.toString()
    const path = new URL(url).pathname
    if (path === "/api/v1/style-guidelines") {
      return new Response("[]", { headers: { "content-type": "application/json" } })
    }
    throw new Error(`Unexpected request: ${path}`)
  }
  const saved: import("../src/api/generated/types.gen").CompetitionWrite[] = []
  const view = render(
    createElement(
      QueryClientProvider,
      { client: new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } }) },
      createElement(CompetitionEditor, {
        copySources: [sourceCompetition],
        onClose: () => {},
        onSave: async (body) => {
          saved.push(body)
        },
      }),
    ),
  )
  const user = userEvent.setup()
  await user.selectOptions(await view.findByRole("combobox", { name: "Kopier oppsett fra en tidligere konkurranse" }), [
    sourceCompetition.id,
  ])
  await waitFor(() => {
    assert.equal(input(view.getByLabelText("Dato")).value, "28.02.2025")
    assert.equal(input(view.getByLabelText("Påmeldingsfrist")).value, "31.01.2025")
  })
  assert.equal(input(view.getByRole("checkbox", { name: "Vis dommernavn på dommerskjema" })).checked, true)
  assert.equal(input(view.getByRole("checkbox", { name: /Del bedømminger i kategorien/ })).checked, true)
  assert.equal(input(view.getByRole("textbox", { name: "Beskrivelse" })).value, sourceCompetition.description)
  assert.deepEqual(
    view.getAllByRole("spinbutton").map((element) => input(element).value),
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

test("competition creation retries loading the list of copy sources", async () => {
  globalThis.fetch = async (input) => {
    const url = input instanceof Request ? input.url : input.toString()
    const path = new URL(url).pathname
    if (path === "/api/v1/style-guidelines") {
      return new Response("[]", { headers: { "content-type": "application/json" } })
    }
    throw new Error(`Unexpected request: ${path}`)
  }
  let retryCalls = 0
  const RetryEditor = () => {
    const [failed, setFailed] = useState(true)
    return createElement(CompetitionEditor, {
      copySources: [],
      copySourcesError: failed,
      retryCopySources: async () => {
        retryCalls += 1
        setFailed(false)
      },
      onClose: () => {},
      onSave: async () => {},
    })
  }
  const view = render(withQueryClient(createElement(RetryEditor)))
  const user = userEvent.setup()

  assert.ok(view.getByRole("alert"))
  await user.click(view.getByRole("button", { name: "Prøv igjen" }))

  await waitFor(() => assert.equal(view.queryByRole("alert"), null))
  assert.equal(retryCalls, 1)
})

test("active and archived tabs filter competitions by archived status", async () => {
  const competitions = [
    competitionFixture({ id: "planning", name: "Planlegging", status: "PLANNING" }),
    competitionFixture({ id: "completed", name: "Fullført", status: "COMPLETED" }),
    competitionFixture({ id: "archived", name: "Arkivert", status: "ARCHIVED" }),
  ]
  const view = render(createElement(MemoryRouter, null, createElement(CompetitionTable, { competitions })))
  const ids = () =>
    new Set(
      [...view.container.querySelectorAll("[data-competition-id]")].map(
        (link) => (link as HTMLElement).dataset.competitionId,
      ),
    )
  assert.deepEqual(ids(), new Set(["planning", "completed"]))

  await userEvent.setup().click(view.getByRole("tab", { name: "Arkiverte" }))
  assert.deepEqual(ids(), new Set(["archived"]))

  await userEvent.setup().click(view.getByRole("tab", { name: "Aktive" }))
  assert.deepEqual(ids(), new Set(["planning", "completed"]))
})

test("keeps competition controls visible and hides previous rows while the next page is loading", async () => {
  let finishRequest: (() => void) | undefined
  const DelayedList = () => {
    const [competitions, setCompetitions] = useState([
      competitionFixture({ id: "old", name: "Gammelt søkeresultat" }),
    ])
    const [isFetching, setIsFetching] = useState(false)
    const loadNextPage = async () => {
      setIsFetching(true)
      await new Promise<void>((resolve) => {
        finishRequest = resolve
      })
      setCompetitions([competitionFixture({ id: "new", name: "Nytt søkeresultat" })])
      setIsFetching(false)
    }

    return createElement(
      MemoryRouter,
      null,
      createElement("button", { type: "button", onClick: () => void loadNextPage() }, "Hent neste side"),
      createElement(CompetitionTable, { competitions, isFetching }),
    )
  }
  const view = render(createElement(DelayedList))
  await userEvent.setup().click(view.getByRole("button", { name: "Hent neste side" }))

  assert.ok(view.getByRole("tab", { name: "Aktive" }))
  assert.ok(view.getByRole("searchbox", { name: /Søk i konkurranser/ }))
  assert.equal(view.getByRole("tabpanel").getAttribute("aria-busy"), "true")
  assert.equal(view.queryByText("Gammelt søkeresultat"), null)
  assert.equal(view.queryByText("Fant ingen konkurranser."), null)

  finishRequest?.()
  await waitFor(() => assert.ok(view.getByText("Nytt søkeresultat")))
})

test("shows distinct empty states for an unfiltered list and a filtered list with no matches", () => {
  const emptyModel = readyModel({ competitions: [], totalItems: 0 })
  const unfiltered = render(
    createElement(
      MemoryRouter,
      { initialEntries: ["/konkurranser"] },
      createElement(CompetitionPageContent, { model: emptyModel, listRef: { current: null } }),
    ),
  )
  assert.ok(unfiltered.getByText("Det finnes ingen konkurranser ennå."))
  unfiltered.unmount()

  const filtered = render(
    createElement(
      MemoryRouter,
      { initialEntries: ["/konkurranser?sok=ukjent"] },
      createElement(CompetitionPageContent, { model: emptyModel, listRef: { current: null } }),
    ),
  )
  assert.ok(filtered.getByText("Fant ingen konkurranser."))
})

test("keeps controls on a 503 after debounced search and retries successfully", async () => {
  const searches: string[] = []
  let searchAttempts = 0
  let finishSearch: ((response: Response) => void) | undefined
  globalThis.fetch = async (request) => {
    const url = new URL(request instanceof Request ? request.url : request.toString())
    const search = url.searchParams.get("search") ?? ""
    searches.push(search)
    if (search === "lager") {
      searchAttempts += 1
      if (searchAttempts === 1) {
        return new Promise<Response>((resolve) => {
          finishSearch = resolve
        })
      }
    }
    return Response.json({
      items: [
        competitionFixture({
          id: "competition-1",
          name: search ? "Ny konkurranse" : "Eksisterende konkurranse",
        }),
      ],
      page: 0,
      size: 10,
      totalItems: 1,
      totalPages: 1,
    })
  }
  const SearchPage = () => {
    const model = useCompetitionPage(profileFixture, async () => {})
    if (model.status === "ready") {
      return createElement(CompetitionPageContent, { model, listRef: { current: null } })
    }
    return createElement("p", { role: model.status === "error" ? "alert" : "status" }, model.status)
  }
  const view = render(withQueryClient(createElement(MemoryRouter, null, createElement(SearchPage))))
  await waitFor(() => assert.deepEqual(searches, [""]))
  await waitFor(() => assert.ok(view.getByRole("searchbox", { name: /Søk i konkurranser/ })))
  searches.length = 0

  await userEvent.setup({ delay: 10 }).type(view.getByRole("searchbox", { name: /Søk i konkurranser/ }), "lager")
  await waitFor(() => assert.deepEqual(searches, ["lager"]), { timeout: 1500 })
  assert.deepEqual(searches, ["lager"])
  finishSearch?.(new Response('{"message":"temporary failure"}', { status: 503 }))
  await waitFor(() => assert.ok(view.getByRole("alert")))
  assert.ok(view.getByRole("tab", { name: "Aktive" }))
  assert.ok(view.getByRole("searchbox", { name: /Søk i konkurranser/ }))
  assert.equal(view.queryByText("Eksisterende konkurranse"), null)

  await userEvent.setup().click(view.getByRole("button", { name: "Prøv igjen" }))
  await waitFor(() => assert.ok(view.getByText("Ny konkurranse")))
  assert.deepEqual(searches, ["lager", "lager"])
})

test("keeps competition controls after the initial list request fails and retries successfully", async () => {
  let finishInitialRequest: ((response: Response) => void) | undefined
  let attempts = 0
  const searches: string[] = []
  globalThis.fetch = async (request) => {
    const url = new URL(request instanceof Request ? request.url : request.toString())
    searches.push(url.searchParams.get("search") ?? "")
    attempts += 1
    if (attempts === 1) {
      return new Promise<Response>((resolve) => {
        finishInitialRequest = resolve
      })
    }
    return Response.json({
      items: [competitionFixture({ id: "competition-1", name: "Lastet konkurranse" })],
      page: 0,
      size: 10,
      totalItems: 1,
      totalPages: 1,
    })
  }
  const FirstLoadPage = () => {
    const model = useCompetitionPage(profileFixture, async () => {})
    return model.status === "ready"
      ? createElement(CompetitionPageContent, { model, listRef: { current: null } })
      : createElement("p", { role: model.status === "error" ? "alert" : "status" }, model.status)
  }
  const view = render(withQueryClient(createElement(MemoryRouter, null, createElement(FirstLoadPage))))
  await waitFor(() => assert.deepEqual(searches, [""]))
  finishInitialRequest?.(new Response('{"message":"temporary failure"}', { status: 503 }))

  await waitFor(() => assert.ok(view.getByRole("alert")))
  assert.ok(view.getByRole("tab", { name: "Aktive" }))
  assert.ok(view.getByRole("searchbox", { name: /Søk i konkurranser/ }))
  assert.equal(view.queryByText("Det finnes ingen konkurranser ennå."), null)

  await userEvent.setup().click(view.getByRole("button", { name: "Prøv igjen" }))
  await waitFor(() => assert.ok(view.getByText("Lastet konkurranse")))
  assert.deepEqual(searches, ["", ""])
})

test("restores focus to the competition after the returned list finishes loading", async () => {
  const ReturningPage = () => {
    const [search] = useSearchParams()
    const [isFetching, setIsFetching] = useState(false)
    const selectedId = search.get("konkurranse")
    const { listRef, returnToList } = useCompetitionListReturn(selectedId, isFetching)
    return createElement(
      "div",
      null,
      createElement(
        "button",
        {
          type: "button",
          onClick: () => {
            setIsFetching(true)
            returnToList("competition-1")
          },
        },
        "Tilbake til konkurranser",
      ),
      createElement(
        "div",
        { ref: listRef },
        isFetching
          ? createElement("p", { role: "status" }, "Laster konkurranser …")
          : createElement("a", { href: "/konkurranser", "data-competition-id": "competition-1" }, "Målkonkurranse"),
      ),
      createElement("button", { type: "button", onClick: () => setIsFetching(false) }, "Ferdig lasting"),
    )
  }
  const view = render(
    createElement(
      MemoryRouter,
      { initialEntries: ["/konkurranser?konkurranse=competition-1"] },
      createElement(ReturningPage),
    ),
  )

  await userEvent.setup().click(view.getByRole("button", { name: "Tilbake til konkurranser" }))
  assert.ok(view.getByRole("status"))
  await userEvent.setup().click(view.getByRole("button", { name: "Ferdig lasting" }))
  await waitFor(() => assert.equal(document.activeElement?.textContent, "Målkonkurranse"))
})

test("allows choosing a page size when the competitions fit on one page", async () => {
  const LocationProbe = () => createElement("output", null, useLocation().search)
  const view = render(
    createElement(
      MemoryRouter,
      null,
      createElement(CompetitionTable, {
        competitions: [competitionFixture({ id: "one", name: "Én konkurranse" })],
        totalPages: 1,
      }),
      createElement(LocationProbe),
    ),
  )
  const user = userEvent.setup()
  const sizeControl = view.getByRole("button", { name: "Rader per side: 10" })
  await user.click(sizeControl)
  await user.click(view.getByRole("button", { name: "25" }))
  await waitFor(() =>
    assert.equal(
      new URLSearchParams(requiredElement(view.container.querySelector("output")).textContent?.slice(1)).get("size"),
      "25",
    ),
  )
  assert.ok(view.getByRole("button", { name: "Rader per side: 25" }))
})

test("all-competitions bottom-nav destination opens the all-competitions section on mobile", async () => {
  Object.defineProperty(dom, "matchMedia", { value: mediaQuery, configurable: true, writable: true })
  const view = render(
    createElement(
      MemoryRouter,
      { initialEntries: ["/konkurranser"] },
      createElement(
        "div",
        null,
        createElement(Link, { to: "/konkurranser#all-competitions" }, "Alle konkurranser"),
        createElement(CompetitionPageContent, {
          model: readyModel({
            competitions: [
              competitionFixture({ id: "one", name: "Konkurranse én" }),
              competitionFixture({ id: "two", name: "Konkurranse to", status: "REGISTRATION" }),
            ],
            totalItems: 2,
          }),
          listRef: { current: null },
        }),
      ),
    ),
  )
  assert.equal(
    requiredElement(view.container.querySelector("#all-competitions button")).getAttribute("aria-expanded"),
    "false",
  )
  await userEvent.setup().click(view.getByRole("link", { name: "Alle konkurranser" }))
  await waitFor(() =>
    assert.equal(
      requiredElement(view.container.querySelector("#all-competitions button")).getAttribute("aria-expanded"),
      "true",
    ),
  )
})

test("all-competitions section is hidden when there is only one competition", () => {
  Object.defineProperty(dom, "matchMedia", { value: mediaQuery, configurable: true, writable: true })
  const view = render(
    createElement(
      MemoryRouter,
      null,
      createElement(CompetitionPageContent, {
        model: readyModel({ competitions: [competitionFixture({ id: "one", name: "Konkurranse én" })], totalItems: 1 }),
        listRef: { current: null },
      }),
    ),
  )
  assert.equal(view.container.querySelector("#all-competitions"), null)
})

test("mobile all-competitions section uses the server total rather than the current page length", () => {
  Object.defineProperty(dom, "matchMedia", { value: mediaQuery, configurable: true, writable: true })
  const view = render(
    createElement(
      MemoryRouter,
      null,
      createElement(CompetitionPageContent, {
        model: readyModel({
          competitions: [competitionFixture({ id: "one", name: "Konkurranse én" })],
          totalItems: 3,
          totalPages: 3,
        }),
        listRef: { current: null },
      }),
    ),
  )

  assert.ok(view.container.querySelector("#all-competitions"))
})

test("own-entry load error can be retried successfully in competition detail", async () => {
  Object.defineProperty(dom, "matchMedia", { value: mediaQuery, configurable: true, writable: true })
  let retryCalls = 0
  const RetryPage = () => {
    const [failed, setFailed] = useState(true)
    return createElement(
      CompetitionPageContent,
      {
        model: readyModel({
          view: { kind: "detail", competition: competitionFixture({ id: "one", name: "Konkurranse én" }) },
          ownEntriesError: failed,
          retryOwnEntries: async () => {
            retryCalls += 1
            setFailed(false)
          },
        }),
        listRef: { current: null },
      },
    )
  }
  const view = render(createElement(MemoryRouter, null, createElement(RetryPage)))

  assert.ok(view.getByRole("alert"))
  await userEvent.setup().click(view.getByRole("button", { name: "Prøv igjen" }))

  await waitFor(() => assert.equal(view.queryByRole("alert"), null))
  assert.equal(retryCalls, 1)
})

test("empty filtered competition pages show the no-results message", () => {
  const view = render(
    createElement(
      MemoryRouter,
      { initialEntries: ["/konkurranser?sok=ukjent"] },
      createElement(CompetitionPageContent, {
        model: readyModel({ competitions: [] }),
        listRef: { current: null },
      }),
    ),
  )

  assert.ok(view.getByText("Fant ingen konkurranser."))
  assert.ok(view.getByRole("searchbox"), "the search control must remain available to clear a no-results filter")
})

test("mobile judge tab shows only competitions with an actual assignment", () => {
  Object.defineProperty(dom, "matchMedia", { value: mediaQuery, configurable: true, writable: true })
  const competitions = [
    competitionFixture({ id: "assigned", name: "Tildelt konkurranse", status: "JUDGING" }),
    competitionFixture({ id: "other", name: "Annen pågående konkurranse", status: "JUDGING" }),
  ]
  const visible = filterJudgeAssignmentCompetitions(competitions, ["assigned"])
  const view = render(
    createElement(
      MemoryRouter,
      { initialEntries: ["/konkurranser?mobil=dommer"] },
      createElement(CompetitionPageContent, {
        model: readyModel({ competitions: visible, totalItems: visible.length }),
        listRef: { current: null },
      }),
    ),
  )
  assert.ok(view.getByText("Tildelt konkurranse"))
  assert.equal(view.queryByText("Annen pågående konkurranse"), null)
  assert.equal(view.container.querySelector(".mobile__start-screen") !== null, true)
})

test("mobile judge flow opens the assigned competition and renders its assigned entries", async () => {
  Object.defineProperty(dom, "matchMedia", { value: mediaQuery, configurable: true, writable: true })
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
  let savedReview: Record<string, unknown> | undefined
  globalThis.fetch = async (input, init = {}) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = request.url
    const method = request.method
    if (url.includes("judge-assignments/assignment-1") && method === "PUT") {
      savedReview = JSON.parse(await request.clone().text())
      return new Response(null, { status: 200 })
    }
    if (url.includes("judge-assignments/page"))
      return Response.json({ items: [assignment], page: 0, size: 10, totalItems: 1, totalPages: 1 })
    return new Response(JSON.stringify([assignment]), { status: 200, headers: { "content-type": "application/json" } })
  }
  const competition = competitionFixture({
    id: "assigned",
    name: "Tildelt konkurranse",
    organizationId: "org-1",
    status: "JUDGING",
    hasEntries: true,
  })
  const profile: import("../src/api/generated/types.gen").Profile = {
    ...profileFixture,
    id: "judge-1",
    organizations: [{ id: "org-1", name: "Organization", roles: ["JUDGE"], organizationNumber: "123456789" }],
  }
  const Screen = () => {
    const location = useLocation()
    const params = new URLSearchParams(location.search)
    if (params.has("konkurranse"))
      return createElement(CompetitionDetailView, {
        context: {
          selected: competition,
          view: { kind: "detail", competition },
          profile,
          ownEntryIds: [],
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
        model: readyModel({
          profile,
          competitions: filterJudgeAssignmentCompetitions([competition], ["assigned"]),
          totalItems: 1,
        }),
        listRef: { current: null },
      }),
    )
  }
  const view = render(
    createElement(
      QueryClientProvider,
      { client: new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } }) },
      createElement(MemoryRouter, { initialEntries: ["/konkurranser?mobil=dommer"] }, createElement(Screen)),
    ),
  )
  const user = userEvent.setup()
  await user.click(view.getByRole("link", { name: /Tildelt konkurranse/ }))
  await view.findByRole("tab", { name: /judge/i }).catch(async () => view.findByRole("tabpanel"))
  await waitFor(() => assert.ok(view.getByText(/Pilsner/)))
  assert.ok(view.getByText(/ENTRY1/))
  await user.click(view.getByRole("button", { name: "Bedøm bidrag" }))
  const scoreInput = requiredElement(view.container.querySelector<HTMLInputElement>('input[name="score"]'))
  await user.clear(scoreInput)
  await user.type(scoreInput, "42")
  await user.click(view.getByRole("button", { name: "Lagre" }))
  await waitFor(() => assert.equal(savedReview?.score, 42))
  assert.ok(view.getByText(/lagret/i))
})

test("return to registration is disabled after the registration deadline", async () => {
  globalThis.fetch = async () => new Response("{}", { status: 503 })
  const selected = competitionFixture({
    id: "competition-1",
    organizationId: "org",
    name: "Dømmekonkurranse",
    organizerId: "organizer-1",
    registrationDeadline: "2000-01-01",
    status: "JUDGING",
    hasEntries: true,
  })
  const view = render(
    withQueryClient(
      createElement(
        MemoryRouter,
        null,
        createElement(CompetitionDetailView, {
          context: {
            selected,
            view: { kind: "detail", competition: selected },
            profile: {
              ...profileFixture,
              organizations: [
                { id: "org", name: "Organization", roles: ["ORGANIZER"], organizationNumber: "123456789" },
              ],
            },
            onBack: () => {},
            onEdit: () => {},
            onStatusChange: async () => {},
            refreshSession: async () => {},
          },
        }),
      ),
    ),
  )
  assert.equal(input(view.getByRole("button", { name: "Tilbake til påmelding" })).disabled, true)
})

test("disables competition status changes while saving and ignores repeated clicks", async () => {
  let finishStatusChange: (() => void) | undefined
  const onStatusChange = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        finishStatusChange = resolve
      }),
  )
  const selected = competitionFixture({
    id: "competition-1",
    organizationId: "org",
    organizerId: "organizer-1",
    name: "Bryggecup",
    status: "PLANNING",
  })
  const view = render(
    withQueryClient(
      createElement(
        MemoryRouter,
        null,
        createElement(CompetitionDetailView, {
          context: {
            selected,
            view: { kind: "detail", competition: selected },
            profile: {
              ...profileFixture,
              organizations: [{ id: "org", name: "Demo", roles: ["ORGANIZER"], organizationNumber: "123456789" }],
            },
            onBack: () => {},
            onEdit: () => {},
            onStatusChange,
            refreshSession: async () => {},
          },
        }),
      ),
    ),
  )
  const user = userEvent.setup()
  const button = view.getByRole("button", { name: "Start påmelding" }) as HTMLButtonElement

  await user.click(button)
  assert.equal(button.disabled, true)
  await user.dblClick(button)
  assert.equal(onStatusChange.mock.calls.length, 1)
  assert.ok(finishStatusChange)

  finishStatusChange?.()
  await waitFor(() => assert.equal(button.disabled, false))
})

for (const scenario of [
  { name: "no flights", hasEntries: false },
  { name: "an entry not placed in a flight", hasEntries: true },
]) {
  test(`start judging is disabled with ${scenario.name}`, () => {
    const selected = competitionFixture({
      id: "competition-1",
      organizationId: "org",
      name: "Dømmekonkurranse",
      organizerId: "organizer-1",
      status: "REGISTRATION",
      hasEntries: scenario.hasEntries,
    })
    const view = render(
      withQueryClient(
        createElement(
          MemoryRouter,
          null,
          createElement(CompetitionDetailView, {
            context: {
              selected,
              view: { kind: "detail", competition: selected },
              profile: {
                ...profileFixture,
                organizations: [
                  { id: "org", name: "Organization", roles: ["ORGANIZER"], organizationNumber: "123456789" },
                ],
              },
              ownEntryIds: [],
              onBack: () => {},
              onEdit: () => {},
              onStatusChange: async () => {},
              refreshSession: async () => {},
            },
          }),
        ),
      ),
    )

    assert.equal(input(view.getByRole("button", { name: "Start dømming" })).disabled, true)
    assert.ok(view.getByText("Opprett minst én flight og plasser alle bidrag i en flight før dømming starter."))
  })
}
