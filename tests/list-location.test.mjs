import assert from "node:assert/strict"
import { after, afterEach, before, test } from "node:test"

import { JSDOM } from "jsdom"
import { createElement } from "react"
import { MemoryRouter, useLocation } from "react-router"
import { createServer } from "vite"

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" })
globalThis.window = dom.window
globalThis.document = dom.window.document
Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true })
globalThis.HTMLElement = dom.window.HTMLElement
globalThis.IS_REACT_ACT_ENVIRONMENT = true

let server
let render
let cleanup
let waitFor
let ListPageLimitHarness

before(async () => {
  ;({ render, cleanup, waitFor } = await import("@testing-library/react"))
  server = await createServer({
    server: { middlewareMode: true, preTransformRequests: false, ws: false },
    appType: "custom",
  })
  const { useListLocation, useListLocationPageLimit } = await server.ssrLoadModule(
    "/src/shared/tables/useListLocation.ts",
  )
  ListPageLimitHarness = ({ pageCount }) => {
    const list = useListLocation("name", ["name"])
    useListLocationPageLimit(list.pagination.pageIndex, pageCount, list.update)
    const location = useLocation()
    return createElement("output", { "data-testid": "search" }, location.search)
  }
})

afterEach(() => cleanup())

after(async () => {
  await server?.close()
  dom.window.close()
})

const renderPageLimit = (pageCount, initialEntry) =>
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
