import assert from "node:assert/strict"
import { after, afterEach, before, test } from "node:test"

import { JSDOM } from "jsdom"
import { createElement } from "react"
import { createServer } from "vite"

import { readCatalog } from "../scripts/message-catalogs.mjs"

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" })
globalThis.window = dom.window
globalThis.document = dom.window.document
globalThis.localStorage = dom.window.localStorage
Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true })
for (const name of [
  "Element",
  "HTMLElement",
  "HTMLDialogElement",
  "HTMLInputElement",
  "HTMLSelectElement",
  "HTMLTextAreaElement",
  "MutationObserver",
  "FormData",
  "Node",
]) {
  globalThis[name] = dom.window[name]
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true
// oxlint-disable-next-line frontend-style/arrow-functions
dom.window.HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
// oxlint-disable-next-line frontend-style/arrow-functions
dom.window.HTMLDialogElement.prototype.close = function () {
  this.open = false
}

let server
let CollectionAdminDialogs
let VersionAdminDialogs
let render
let cleanup
let waitFor
let userEvent
let calls
const originalFetch = globalThis.fetch

before(async () => {
  ;({ render, cleanup, waitFor } = await import("@testing-library/react"))
  ;({ default: userEvent } = await import("@testing-library/user-event"))
  server = await createServer({
    server: { middlewareMode: true, preTransformRequests: false, ws: false },
    appType: "custom",
  })
  for (const language of ["en", "nb"]) {
    const { installMessages } = await server.ssrLoadModule("/src/i18n/messages.ts")
    installMessages(language, await readCatalog(language))
  }
  ;({ CollectionAdminDialogs } = await server.ssrLoadModule(
    "/src/features/style-guidelines/CollectionAdminDialogs.tsx",
  ))
  ;({ VersionAdminDialogs } = await server.ssrLoadModule("/src/features/style-guidelines/VersionAdminDialogs.tsx"))
})

afterEach(() => {
  cleanup()
  globalThis.fetch = originalFetch
})

after(async () => {
  await server?.close()
  dom.window.close()
})

const defaults = (editor, overrides = {}) => ({
  editor,
  close: () => {},
  select: () => {},
  setNotice: () => {},
  refreshLists: () => {},
  refreshSession: async () => {},
  run: async (action) => action(),
  invalidateVersion: () => {},
  ...overrides,
})

const mockStyleGuidelineApi = (responseForPath) => {
  globalThis.fetch = async (request) => {
    const url = new URL(request.url)
    const body = request.method === "GET" ? undefined : await request.json()
    calls.push({ path: url.pathname, method: request.method, body })
    const response =
      url.pathname === "/api/v1/auth/csrf"
        ? { token: "csrf-token", headerName: "X-CSRF-TOKEN" }
        : responseForPath(url.pathname)
    return new Response(JSON.stringify(response), { headers: { "content-type": "application/json" } })
  }
}

test("collection dialog creates a collection and refreshes the list and selection", async () => {
  const selected = []
  const notices = []
  const refreshLists = () => selected.push("refresh")
  calls = []
  mockStyleGuidelineApi(() => ({ id: "collection-new" }))
  const view = render(
    createElement(
      CollectionAdminDialogs,
      defaults(
        { kind: "createGuideline" },
        {
          select: (id) => selected.push(id),
          setNotice: (notice) => notices.push(notice),
          refreshLists,
        },
      ),
    ),
  )
  const user = userEvent.setup()
  await user.type(view.getByRole("textbox", { name: /samlingsnavn/i }), "Test collection")
  await user.selectOptions(view.getByRole("combobox", { name: /drikketype/i }), "MEAD")
  await user.click(view.getByRole("button", { name: "Lagre" }))

  await waitFor(() =>
    assert.equal(
      calls.filter(({ path }) => path === "/api/v1/style-guidelines").length,
      1,
      view.container.querySelector('[role="alert"]')?.textContent,
    ),
  )
  const createCall = calls.find(({ path }) => path === "/api/v1/style-guidelines")
  assert.deepEqual(createCall.body, { name: "Test collection", beverageType: "MEAD" })
  assert.deepEqual(selected, ["refresh", "collection-new"])
  assert.deepEqual(notices, ["Samlingen er opprettet."])
})

test("version dialog copies categories when creating a version", async () => {
  const selected = []
  const notices = []
  let refreshCount = 0
  const categories = [{ number: 1, name: "Lager", styles: [{ code: "A", name: "Pilsner" }] }]
  calls = []
  mockStyleGuidelineApi(() => ({ id: "version-new" }))
  const view = render(
    createElement(
      VersionAdminDialogs,
      defaults(
        {
          kind: "createVersion",
          guideline: { id: "collection-1", name: "Test collection" },
          source: { version: { label: "2025", categories } },
        },
        {
          select: (...selection) => selected.push(selection),
          setNotice: (notice) => notices.push(notice),
          refreshLists: () => refreshCount++,
        },
      ),
    ),
  )
  const user = userEvent.setup()
  await user.type(view.getByRole("textbox", { name: /versjonsnavn/i }), "2026")
  await user.click(view.getByRole("checkbox", { name: /kopier kategorier og stiler/i }))
  await user.click(view.getByRole("button", { name: "Lagre" }))

  await waitFor(() =>
    assert.equal(
      calls.filter(({ path }) => path.endsWith("/versions")).length,
      1,
      view.container.querySelector('[role="alert"]')?.textContent,
    ),
  )
  const createCall = calls.find(({ path }) => path.endsWith("/versions"))
  assert.deepEqual(createCall.body, { label: "2026", categories })
  assert.equal(refreshCount, 1)
  assert.deepEqual(selected, [["collection-1", "version-new"]])
  assert.deepEqual(notices, ["Versjonen er opprettet."])
})
