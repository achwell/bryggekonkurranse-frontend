// @vitest-environment node

import assert from "node:assert/strict"

import { Window } from "happy-dom"
import { createElement } from "react"
import type { ComponentType } from "react"
import { MemoryRouter, useLocation } from "react-router"
import { afterAll, afterEach, beforeAll, test } from "vitest"

const dom = new Window({ url: "http://localhost" })
Object.defineProperty(globalThis, "window", { value: dom, configurable: true })
Object.defineProperty(globalThis, "document", { value: dom.document, configurable: true, writable: true })
Object.defineProperty(globalThis, "navigator", { value: dom.navigator, configurable: true })
Object.defineProperty(globalThis, "HTMLElement", { value: dom.HTMLElement, configurable: true, writable: true })
globalThis.IS_REACT_ACT_ENVIRONMENT = true

let render: typeof import("@testing-library/react").render
let cleanup: typeof import("@testing-library/react").cleanup
let waitFor: typeof import("@testing-library/react").waitFor
let ListPageLimitHarness: ComponentType<{ pageCount: number }>

beforeAll(async () => {
  ;({ render, cleanup, waitFor } = await import("@testing-library/react"))
  const { useListLocation, useListLocationPageLimit } = await import("../src/shared/tables/useListLocation.ts")
  ListPageLimitHarness = ({ pageCount }) => {
    const list = useListLocation("name", ["name"])
    useListLocationPageLimit(list.pagination.pageIndex, pageCount, list.update)
    const location = useLocation()
    return createElement("output", { "data-testid": "search" }, location.search)
  }
})

afterEach(() => cleanup())

afterAll(async () => {
  await dom.happyDOM.close()
})

const renderPageLimit = (pageCount: number, initialEntry: string) =>
  render(
    createElement(MemoryRouter, { initialEntries: [initialEntry] }, createElement(ListPageLimitHarness, { pageCount })),
  )

test("useListLocation clamps an out-of-range page and preserves other query parameters", async () => {
  const view = renderPageLimit(3, "/users?side=8&sortering=name.asc&roller=JUDGE")

  await waitFor(() => {
    const params = new URLSearchParams(view.getByTestId("search").textContent)
    assert.equal(params.get("side"), "3")
    assert.equal(params.get("sortering"), "name.asc")
    assert.equal(params.get("roller"), "JUDGE")
  })
})

test("useListLocation removes the page parameter when the list has no pages", async () => {
  const view = renderPageLimit(0, "/users?side=2&sortering=name.asc")

  await waitFor(() => {
    const params = new URLSearchParams(view.getByTestId("search").textContent)
    assert.equal(params.has("side"), false)
    assert.equal(params.get("sortering"), "name.asc")
  })
})

test("useListLocation keeps an in-range page unchanged", async () => {
  const view = renderPageLimit(3, "/users?side=2")

  await waitFor(() => assert.equal(new URLSearchParams(view.getByTestId("search").textContent).get("side"), "2"))
})
