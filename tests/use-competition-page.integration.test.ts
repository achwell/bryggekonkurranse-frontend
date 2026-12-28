// @vitest-environment node

import assert from "node:assert/strict"

import { act, renderHook } from "@testing-library/react"
import { Window } from "happy-dom"
import { createElement } from "react"
import type { ReactNode } from "react"
import { MemoryRouter, useNavigate } from "react-router"
import { afterAll, beforeAll, test, vi } from "vitest"

const dom = new Window({ url: "http://localhost" })
Object.defineProperty(globalThis, "window", { value: dom, configurable: true })
Object.defineProperty(globalThis, "document", { value: dom.document, configurable: true, writable: true })
Object.defineProperty(globalThis, "localStorage", { value: dom.localStorage, configurable: true, writable: true })
Object.defineProperty(globalThis, "navigator", { value: dom.navigator, configurable: true })
Object.defineProperty(globalThis, "MutationObserver", { value: dom.MutationObserver, configurable: true })
Object.defineProperty(globalThis, "HTMLElement", { value: dom.HTMLElement, configurable: true })
globalThis.IS_REACT_ACT_ENVIRONMENT = true

type CompetitionQuery = {
  competitions?: Array<{ id: string; name: string }>
  isLoading: boolean
  isError: boolean
  refetch: () => void
}
type OwnEntriesQuery = { data?: Array<{ id: string }>; isLoading: boolean; isFetching?: boolean; isError?: boolean; refetch?: () => void }
declare global {
  var __competitionQuery: CompetitionQuery | undefined
  var __ownEntriesQuery: OwnEntriesQuery | undefined
  var __ownEntriesCalls: unknown[][]
  var __testNavigate: (to: string) => void
}

globalThis.__competitionQuery = undefined
globalThis.__ownEntriesQuery = undefined
globalThis.__ownEntriesCalls = []

let useCompetitionPage: typeof import("../src/features/competitions/useCompetitionPage").useCompetitionPage

vi.mock("../src/features/competitions/competitionsApi", () => ({
  useCompetitionsPageQuery: () => {
    const query = globalThis.__competitionQuery!
    return {
      data: query.competitions
        ? { items: query.competitions, page: 0, size: 10, totalItems: query.competitions.length, totalPages: 1 }
        : undefined,
      isLoading: query.isLoading,
      isError: query.isError,
      refetch: query.refetch,
    }
  },
  useCompetitionByIdQuery: (id: string) => {
    const query = globalThis.__competitionQuery!
    return {
      data: query.competitions?.find((competition) => competition.id === id),
      isLoading: query.isLoading,
      isError: query.isError,
      refetch: query.refetch,
    }
  },
}))
vi.mock("../src/features/competitions/beerEntriesApi", () => ({
  useBeerEntriesQuery: (...args: unknown[]) => {
    globalThis.__ownEntriesCalls.push(args)
    const query = globalThis.__ownEntriesQuery!
    return {
      ...query,
      isFetching: query.isFetching ?? query.isLoading,
      isError: query.isError ?? false,
      refetch: query.refetch ?? (() => undefined),
    }
  },
}))

beforeAll(async () => {
  ;({ useCompetitionPage } = await import("../src/features/competitions/useCompetitionPage.ts"))
})

afterAll(async () => {
  await dom.happyDOM.close()
})

const profile: import("../src/api/generated/types.gen").Profile = {
  id: "user-1",
  name: "User",
  roles: ["BREWER"],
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
const refreshSession = async () => undefined
const competition = { id: "competition-1", name: "Contest" }
const NavigationCapture = () => {
  const navigate = useNavigate()
  Object.assign(globalThis, { __testNavigate: navigate })
  return null
}
const wrapperFor =
  (url: string) =>
  ({ children }: { children: ReactNode }) =>
    createElement(MemoryRouter, { initialEntries: [url] }, children, createElement(NavigationCapture))

const renderPageHook = (url: string) =>
  renderHook(() => useCompetitionPage(profile, refreshSession), { wrapper: wrapperFor(url) })
const readyModel = (model: ReturnType<typeof useCompetitionPage>) => {
  if (model.status !== "ready") throw new Error(`Expected ready model, got ${model.status}`)
  return model
}

test("hook maps the selected competition URL to the matching detail", () => {
  globalThis.__competitionQuery = {
    competitions: [competition],
    isLoading: false,
    isError: false,
    refetch: () => undefined,
  }
  globalThis.__ownEntriesQuery = { data: [{ id: "entry-1" }], isLoading: false }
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
  globalThis.__ownEntriesQuery = { data: undefined, isLoading: false }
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
  globalThis.__ownEntriesQuery = { data: undefined, isLoading: false }
  const { result, unmount } = renderPageHook("/competitions?konkurranse=missing")

  assert.equal(result.current.status, "ready")
  assert.deepEqual(result.current.view, { kind: "notFound", competitionId: "missing" })
  unmount()
})

test("hook returns the loading status while the competition query is loading", () => {
  globalThis.__competitionQuery = { competitions: undefined, isLoading: true, isError: false, refetch: () => undefined }
  globalThis.__ownEntriesQuery = { data: undefined, isLoading: false }
  const { result, unmount } = renderPageHook("/competitions")

  assert.equal(result.current.status, "loading")
  assert.equal("competitions" in result.current, false)
  assert.equal("view" in result.current, false)
  unmount()
})

test("hook keeps the list shell when the initial competition query fails", () => {
  globalThis.__competitionQuery = { competitions: undefined, isLoading: false, isError: true, refetch: () => undefined }
  globalThis.__ownEntriesQuery = { data: undefined, isLoading: false }
  const { result, unmount } = renderPageHook("/competitions")

  assert.equal(result.current.status, "ready")
  assert.deepEqual(result.current.view, { kind: "list" })
  assert.deepEqual(result.current.competitions, [])
  assert.equal(result.current.isError, true)
  unmount()
})

test("hook loads own entries for a brewer with a selected competition", () => {
  globalThis.__competitionQuery = {
    competitions: [competition],
    isLoading: false,
    isError: false,
    refetch: () => undefined,
  }
  globalThis.__ownEntriesQuery = { data: undefined, isLoading: true }
  globalThis.__ownEntriesCalls = []
  const { result, unmount } = renderPageHook("/competitions?konkurranse=competition-1")

  assert.deepEqual(globalThis.__ownEntriesCalls.at(-1), ["competition-1", true])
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
  globalThis.__ownEntriesQuery = { data: undefined, isLoading: true }
  globalThis.__ownEntriesCalls = []
  const { result, unmount } = renderPageHook("/competitions")

  assert.deepEqual(globalThis.__ownEntriesCalls.at(-1), ["", false])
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
  globalThis.__ownEntriesQuery = { data: undefined, isLoading: true }
  globalThis.__ownEntriesCalls = []
  const nonBrewer = { ...profile, id: "judge-1", roles: [] }
  const { result, unmount } = renderHook(() => useCompetitionPage(nonBrewer, refreshSession), {
    wrapper: wrapperFor("/competitions?konkurranse=competition-1"),
  })

  assert.deepEqual(globalThis.__ownEntriesCalls.at(-1), ["competition-1", false])
  assert.equal(result.current.status, "ready")
  assert.equal(result.current.ownEntriesLoading, false)
  unmount()
})

test("hook transitions from loading to ready when competition data arrives", () => {
  globalThis.__competitionQuery = { competitions: undefined, isLoading: true, isError: false, refetch: () => undefined }
  globalThis.__ownEntriesQuery = { data: undefined, isLoading: false }
  const { result, rerender, unmount } = renderPageHook("/competitions?konkurranse=competition-1")

  assert.equal(String(result.current.status), "loading")

  globalThis.__competitionQuery = {
    competitions: [competition],
    isLoading: false,
    isError: false,
    refetch: () => undefined,
  }
  rerender()

  assert.deepEqual(readyModel(result.current).view, { kind: "detail", competition })
  unmount()
})

test("hook recovers from error to ready when competition data becomes available", () => {
  globalThis.__competitionQuery = { competitions: undefined, isLoading: false, isError: true, refetch: () => undefined }
  globalThis.__ownEntriesQuery = { data: undefined, isLoading: false }
  const { result, rerender, unmount } = renderPageHook("/competitions?konkurranse=competition-1")

  assert.equal(String(result.current.status), "error")

  globalThis.__competitionQuery = {
    competitions: [competition],
    isLoading: false,
    isError: false,
    refetch: () => undefined,
  }
  rerender()

  assert.deepEqual(readyModel(result.current).view, { kind: "detail", competition })
  unmount()
})

test("hook activates own-entry loading when navigation selects a competition", async () => {
  globalThis.__competitionQuery = {
    competitions: [competition],
    isLoading: false,
    isError: false,
    refetch: () => undefined,
  }
  globalThis.__ownEntriesQuery = { data: undefined, isLoading: true }
  globalThis.__ownEntriesCalls = []
  const { result, unmount } = renderHook(() => useCompetitionPage(profile, refreshSession), {
    wrapper: wrapperFor("/competitions"),
  })

  assert.deepEqual(readyModel(result.current).view, { kind: "list" })
  assert.deepEqual(globalThis.__ownEntriesCalls.at(-1), ["", false])
  assert.equal(readyModel(result.current).ownEntriesLoading, false)

  await act(async () => {
    globalThis.__testNavigate("/competitions?konkurranse=competition-1")
  })

  assert.deepEqual(readyModel(result.current).view, { kind: "detail", competition })
  assert.deepEqual(globalThis.__ownEntriesCalls.at(-1), ["competition-1", true])
  assert.equal(readyModel(result.current).ownEntriesLoading, true)
  unmount()
})
