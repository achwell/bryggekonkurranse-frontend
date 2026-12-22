import assert from "node:assert/strict"
import { after, before, test } from "node:test"

import { act, renderHook } from "@testing-library/react"
import { JSDOM } from "jsdom"
import { createElement } from "react"
import { MemoryRouter, useNavigate } from "react-router"
import { createServer } from "vite"

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" })
globalThis.window = dom.window
globalThis.document = dom.window.document
Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true })
globalThis.MutationObserver = dom.window.MutationObserver
globalThis.HTMLElement = dom.window.HTMLElement
globalThis.IS_REACT_ACT_ENVIRONMENT = true

globalThis.__competitionQuery = undefined
globalThis.__ownEntriesQuery = undefined
globalThis.__ownEntriesCalls = []

let server
let useCompetitionPage

before(async () => {
  server = await createServer({
    server: { middlewareMode: true, preTransformRequests: false, ws: false },
    appType: "custom",
    plugins: [
      {
        name: "mock-competition-page-queries",
        enforce: "pre",
        resolveId: (source, importer) => {
          if (!importer?.endsWith("/useCompetitionPage.ts")) return null
          if (source === "./competitionsApi") return "\0mock-competition-api"
          if (source === "./beerEntriesApi") return "\0mock-beer-entries-api"
          return null
        },
        load: (id) => {
          if (id === "\0mock-competition-api")
            return `
              export const useCompetitionsPageQuery = () => {
                const query = globalThis.__competitionQuery
                return { data: query.competitions ? { items: query.competitions, page: 0, size: 10, totalItems: query.competitions.length, totalPages: 1 } : undefined, isLoading: query.isLoading, isError: query.isError, refetch: query.refetch }
              }
              export const useCompetitionByIdQuery = (id) => {
                const query = globalThis.__competitionQuery
                return { data: query.competitions?.find((competition) => competition.id === id), isLoading: query.isLoading, isError: query.isError, refetch: query.refetch }
              }
            `
          if (id === "\0mock-beer-entries-api")
            return "export const useBeerEntriesQuery = (...args) => { globalThis.__ownEntriesCalls.push(args); return globalThis.__ownEntriesQuery }"
          return null
        },
      },
    ],
  })
  ;({ useCompetitionPage } = await server.ssrLoadModule("/src/features/competitions/useCompetitionPage.ts"))
})

after(async () => {
  await server?.close()
  dom.window.close()
})

const profile = { id: "user-1", roles: ["BREWER"] }
const refreshSession = async () => undefined
const competition = { id: "competition-1", name: "Contest" }
const NavigationCapture = () => {
  const navigate = useNavigate()
  Object.assign(globalThis, { __testNavigate: navigate })
  return null
}
const wrapperFor =
  (url) =>
  ({ children }) =>
    createElement(MemoryRouter, { initialEntries: [url] }, children, createElement(NavigationCapture))

const renderPageHook = (url) =>
  renderHook(() => useCompetitionPage(profile, refreshSession), { wrapper: wrapperFor(url) })

test("hook maps the selected competition URL to the matching detail", () => {
  globalThis.__competitionQuery = {
    competitions: [competition],
    isLoading: false,
    isError: false,
    refetch: () => undefined,
  }
  globalThis.__ownEntriesQuery = { currentData: [{ id: "entry-1" }], isLoading: false }
  const { result, unmount } = renderPageHook("/competitions?konkurranse=competition-1")

  assert.equal(result.current.status, "ready")
  assert.deepEqual(result.current.view, { kind: "detail", competition })
  assert.deepEqual(result.current.ownEntryIds, ["entry-1"])
  unmount()
})

test("hook shows the list when no competition URL parameter is present", () => {
  globalThis.__competitionQuery = {
    competitions: [competition],
    isLoading: false,
    isError: false,
    refetch: () => undefined,
  }
  globalThis.__ownEntriesQuery = { currentData: undefined, isLoading: false }
  const { result, unmount } = renderPageHook("/competitions")

  assert.equal(result.current.status, "ready")
  assert.deepEqual(result.current.view, { kind: "list" })
  unmount()
})


test("hook marks an unknown competition URL as not found", () => {
  globalThis.__competitionQuery = {
    competitions: [competition],
    isLoading: false,
    isError: false,
    refetch: () => undefined,
  }
  globalThis.__ownEntriesQuery = { currentData: undefined, isLoading: false }
  const { result, unmount } = renderPageHook("/competitions?konkurranse=missing")

  assert.equal(result.current.status, "ready")
  assert.deepEqual(result.current.view, { kind: "notFound", competitionId: "missing" })
  unmount()
})

test("hook returns the loading status while the competition query is loading", () => {
  globalThis.__competitionQuery = { competitions: undefined, isLoading: true, isError: false, refetch: () => undefined }
  globalThis.__ownEntriesQuery = { currentData: undefined, isLoading: false }
  const { result, unmount } = renderPageHook("/competitions")

  assert.equal(result.current.status, "loading")
  assert.equal("competitions" in result.current, false)
  assert.equal("view" in result.current, false)
  unmount()
})

test("hook returns the error status when the competition query fails", () => {
  globalThis.__competitionQuery = { competitions: undefined, isLoading: false, isError: true, refetch: () => undefined }
  globalThis.__ownEntriesQuery = { currentData: undefined, isLoading: false }
  const { result, unmount } = renderPageHook("/competitions")

  assert.equal(result.current.status, "error")
  assert.equal("competitions" in result.current, false)
  assert.equal("view" in result.current, false)
  unmount()
})

test("hook loads own entries for a brewer with a selected competition", () => {
  globalThis.__competitionQuery = {
    competitions: [competition],
    isLoading: false,
    isError: false,
    refetch: () => undefined,
  }
  globalThis.__ownEntriesQuery = { currentData: undefined, isLoading: true }
  globalThis.__ownEntriesCalls = []
  const { result, unmount } = renderPageHook("/competitions?konkurranse=competition-1")

  assert.deepEqual(globalThis.__ownEntriesCalls.at(-1), ["competition-1", { skip: false }])
  assert.equal(result.current.status, "ready")
  assert.equal(result.current.ownEntriesLoading, true)
  unmount()
})

test("hook skips own-entry loading when no competition is selected", () => {
  globalThis.__competitionQuery = {
    competitions: [competition],
    isLoading: false,
    isError: false,
    refetch: () => undefined,
  }
  globalThis.__ownEntriesQuery = { currentData: undefined, isLoading: true }
  globalThis.__ownEntriesCalls = []
  const { result, unmount } = renderPageHook("/competitions")

  assert.deepEqual(globalThis.__ownEntriesCalls.at(-1), ["", { skip: true }])
  assert.equal(result.current.status, "ready")
  assert.equal(result.current.ownEntriesLoading, false)
  unmount()
})

test("hook skips own-entry loading for users without the brewer role", () => {
  globalThis.__competitionQuery = {
    competitions: [competition],
    isLoading: false,
    isError: false,
    refetch: () => undefined,
  }
  globalThis.__ownEntriesQuery = { currentData: undefined, isLoading: true }
  globalThis.__ownEntriesCalls = []
  const nonBrewer = { id: "judge-1", roles: ["JUDGE"] }
  const { result, unmount } = renderHook(() => useCompetitionPage(nonBrewer, refreshSession), {
    wrapper: wrapperFor("/competitions?konkurranse=competition-1"),
  })

  assert.deepEqual(globalThis.__ownEntriesCalls.at(-1), ["competition-1", { skip: true }])
  assert.equal(result.current.status, "ready")
  assert.equal(result.current.ownEntriesLoading, false)
  unmount()
})

test("hook transitions from loading to ready when competition data arrives", () => {
  globalThis.__competitionQuery = { competitions: undefined, isLoading: true, isError: false, refetch: () => undefined }
  globalThis.__ownEntriesQuery = { currentData: undefined, isLoading: false }
  const { result, rerender, unmount } = renderPageHook("/competitions?konkurranse=competition-1")

  assert.equal(result.current.status, "loading")

  globalThis.__competitionQuery = {
    competitions: [competition],
    isLoading: false,
    isError: false,
    refetch: () => undefined,
  }
  rerender()

  assert.equal(result.current.status, "ready")
  assert.deepEqual(result.current.view, { kind: "detail", competition })
  unmount()
})

test("hook recovers from error to ready when competition data becomes available", () => {
  globalThis.__competitionQuery = { competitions: undefined, isLoading: false, isError: true, refetch: () => undefined }
  globalThis.__ownEntriesQuery = { currentData: undefined, isLoading: false }
  const { result, rerender, unmount } = renderPageHook("/competitions?konkurranse=competition-1")

  assert.equal(result.current.status, "error")

  globalThis.__competitionQuery = {
    competitions: [competition],
    isLoading: false,
    isError: false,
    refetch: () => undefined,
  }
  rerender()

  assert.equal(result.current.status, "ready")
  assert.deepEqual(result.current.view, { kind: "detail", competition })
  unmount()
})

test("hook activates own-entry loading when navigation selects a competition", async () => {
  globalThis.__competitionQuery = {
    competitions: [competition],
    isLoading: false,
    isError: false,
    refetch: () => undefined,
  }
  globalThis.__ownEntriesQuery = { currentData: undefined, isLoading: true }
  globalThis.__ownEntriesCalls = []
  const { result, unmount } = renderHook(() => useCompetitionPage(profile, refreshSession), {
    wrapper: wrapperFor("/competitions"),
  })

  assert.deepEqual(result.current.view, { kind: "list" })
  assert.deepEqual(globalThis.__ownEntriesCalls.at(-1), ["", { skip: true }])
  assert.equal(result.current.ownEntriesLoading, false)

  await act(async () => {
    globalThis.__testNavigate("/competitions?konkurranse=competition-1")
  })

  assert.equal(result.current.status, "ready")
  assert.deepEqual(result.current.view, { kind: "detail", competition })
  assert.deepEqual(globalThis.__ownEntriesCalls.at(-1), ["competition-1", { skip: false }])
  assert.equal(result.current.ownEntriesLoading, true)
  unmount()
})
