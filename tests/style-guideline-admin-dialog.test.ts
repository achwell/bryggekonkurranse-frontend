// @vitest-environment node

import assert from "node:assert/strict"

import { Window } from "happy-dom"
import { createElement } from "react"
import { createServer } from "vite"
import { afterAll, afterEach, beforeAll, test } from "vitest"

import { readCatalog } from "../scripts/message-catalogs.mjs"

const dom = new Window({ url: "http://localhost" })
Object.defineProperty(globalThis, "window", { value: dom, configurable: true })
Object.defineProperty(globalThis, "document", { value: dom.document, configurable: true, writable: true })
globalThis.localStorage = dom.localStorage
Object.defineProperty(globalThis, "navigator", { value: dom.navigator, configurable: true })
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
] as const) {
  Object.defineProperty(globalThis, name, { value: dom[name], configurable: true })
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true
// oxlint-disable-next-line frontend-style/arrow-functions
dom.HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
// oxlint-disable-next-line frontend-style/arrow-functions
dom.HTMLDialogElement.prototype.close = function () {
  this.open = false
}

let server: Awaited<ReturnType<typeof createServer>>
let CollectionAdminDialogs: typeof import("../src/features/style-guidelines/CollectionAdminDialogs.tsx").CollectionAdminDialogs
let VersionAdminDialogs: typeof import("../src/features/style-guidelines/VersionAdminDialogs.tsx").VersionAdminDialogs
let render: typeof import("@testing-library/react").render
let cleanup: typeof import("@testing-library/react").cleanup
let waitFor: typeof import("@testing-library/react").waitFor
let userEvent: typeof import("@testing-library/user-event").default
let setLanguage: typeof import("../src/i18n/language.ts").setLanguage
let calls: Array<{ path: string; method: string; body: unknown }>
const originalFetch = globalThis.fetch
const originalFile = globalThis.File
const originalFormData = globalThis.FormData

beforeAll(async () => {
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
  ;({ setLanguage } = await server.ssrLoadModule("/src/i18n/language.ts"))
  ;({ CollectionAdminDialogs } = await server.ssrLoadModule(
    "/src/features/style-guidelines/CollectionAdminDialogs.tsx",
  ))
  ;({ VersionAdminDialogs } = await server.ssrLoadModule("/src/features/style-guidelines/VersionAdminDialogs.tsx"))
})

afterEach(() => {
  cleanup()
  globalThis.fetch = originalFetch
  Object.defineProperty(globalThis, "File", { value: originalFile, configurable: true })
  Object.defineProperty(globalThis, "FormData", { value: originalFormData, configurable: true })
})

afterAll(async () => {
  await server?.close()
  await dom.happyDOM.close()
})

type DialogDefaults = {
  close: () => void
  select: (guidelineId: string, versionId?: string) => void
  setNotice: (message: string) => void
  refreshLists: () => Promise<void> | void
  refreshSession: () => Promise<void>
  run: (action: () => Promise<void>) => Promise<void>
  invalidateVersion: (versionId: string) => void
}
const defaults = <TEditor>(editor: TEditor, overrides: Partial<DialogDefaults> = {}) => ({
  editor,
  close: () => {},
  select: () => {},
  setNotice: () => {},
  refreshLists: () => {},
  refreshSession: async () => {},
  run: async (action: () => Promise<void>) => action(),
  invalidateVersion: () => {},
  ...overrides,
})

const mockStyleGuidelineApi = (responseForPath: (path: string) => unknown) => {
  globalThis.fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init)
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
  const selected: string[] = []
  const notices: string[] = []
  const refreshLists = () => {
    selected.push("refresh")
  }
  calls = []
  mockStyleGuidelineApi(() => ({ id: "collection-new" }))
  const view = render(
    createElement(
      CollectionAdminDialogs,
      defaults(
        { kind: "createGuideline" as const },
        {
          select: (id: string) => selected.push(id),
          setNotice: (notice: string) => notices.push(notice),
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
  assert.ok(createCall)
  assert.deepEqual(createCall.body, { name: "Test collection", beverageType: "MEAD" })
  assert.deepEqual(selected, ["refresh", "collection-new"])
  assert.deepEqual(notices, ["Samlingen er opprettet."])
})

test("collection dialog shows the cider label in Norwegian and English", () => {
  for (const [language, label] of [
    ["nb", "Sider"],
    ["en", "Cider"],
  ] as const) {
    cleanup()
    setLanguage(language)
    const view = render(createElement(CollectionAdminDialogs, defaults({ kind: "createGuideline" as const })))
    assert.ok(view.getByRole("option", { name: label }))
  }
  setLanguage("nb")
})

test("collection dialog waits for its list refresh before showing success", async () => {
  const notices: string[] = []
  let resolveRefresh!: () => void
  const refresh = new Promise<void>((resolve) => {
    resolveRefresh = resolve
  })
  calls = []
  mockStyleGuidelineApi(() => ({ id: "collection-new" }))
  const view = render(
    createElement(
      CollectionAdminDialogs,
      defaults(
        { kind: "createGuideline" as const },
        { setNotice: (notice: string) => notices.push(notice), refreshLists: () => refresh },
      ),
    ),
  )
  const user = userEvent.setup()
  await user.type(view.getByRole("textbox", { name: /samlingsnavn/i }), "Test collection")
  await user.click(view.getByRole("button", { name: "Lagre" }))

  await waitFor(() =>
    assert.equal(
      calls.some(({ method }) => method === "POST"),
      true,
    ),
  )
  assert.deepEqual(notices, [])
  resolveRefresh()
  await waitFor(() => assert.deepEqual(notices, ["Samlingen er opprettet."]))
})

test("collection dialogs reject an invalid beverage type before calling the API", async () => {
  for (const editor of [
    { kind: "createGuideline" as const },
    {
      kind: "editGuideline" as const,
      guideline: {
        id: "collection-1",
        name: "Test collection",
        beverageType: "BEER" as const,
        versions: [],
        isDefault: false as const,
      },
    },
  ]) {
    cleanup()
    calls = []
    mockStyleGuidelineApi(() => ({ id: "collection-new" }))
    const view = render(createElement(CollectionAdminDialogs, defaults(editor)))
    const user = userEvent.setup()
    if (editor.kind === "createGuideline") {
      await user.type(view.getByRole("textbox", { name: /samlingsnavn/i }), "Test collection")
    }
    const beverageType = view.getByRole("combobox", { name: /drikketype/i }) as HTMLSelectElement
    const invalidOption = document.createElement("option")
    invalidOption.value = "INVALID"
    invalidOption.textContent = "Invalid"
    beverageType.append(invalidOption)
    await user.selectOptions(beverageType, "INVALID")
    await user.click(view.getByRole("button", { name: "Lagre" }))

    await waitFor(() => assert.match(view.getByRole("alert").textContent ?? "", /feltene/i))
    assert.equal(
      calls.some(({ method }) => method !== "GET"),
      false,
    )
  }
})

test("version dialog copies categories when creating a version", async () => {
  const selected: [string, string][] = []
  const notices: string[] = []
  let refreshCount = 0
  const categories = [{ number: 1, name: "Lager", styles: [{ code: "A", name: "Pilsner", entryFields: [] }] }]
  calls = []
  mockStyleGuidelineApi(() => ({ id: "version-new" }))
  const view = render(
    createElement(
      VersionAdminDialogs,
      defaults(
        {
          kind: "createVersion" as const,
          guideline: {
            id: "collection-1",
            name: "Test collection",
            beverageType: "BEER" as const,
            versions: [],
            isDefault: false as const,
          },
          source: { etag: "version-etag", version: { id: "version-source", label: "2025", categories } },
        },
        {
          select: (guidelineId: string, versionId?: string) => {
            assert.ok(versionId)
            selected.push([guidelineId, versionId])
          },
          setNotice: (notice: string) => notices.push(notice),
          refreshLists: () => {
            refreshCount++
          },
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
  assert.ok(createCall)
  assert.deepEqual(createCall.body, { label: "2026", categories })
  assert.equal(refreshCount, 1)
  assert.deepEqual(selected, [["collection-1", "version-new"]])
  assert.deepEqual(notices, ["Versjonen er opprettet."])
})

test("version dialog waits for its list refresh before showing success", async () => {
  const notices: string[] = []
  let resolveRefresh!: () => void
  const refresh = new Promise<void>((resolve) => {
    resolveRefresh = resolve
  })
  calls = []
  mockStyleGuidelineApi(() => ({ id: "version-new" }))
  const view = render(
    createElement(
      VersionAdminDialogs,
      defaults(
        {
          kind: "createVersion" as const,
          guideline: {
            id: "collection-1",
            name: "Test collection",
            beverageType: "BEER" as const,
            versions: [],
            isDefault: false as const,
          },
        },
        { setNotice: (notice: string) => notices.push(notice), refreshLists: () => refresh },
      ),
    ),
  )
  const user = userEvent.setup()
  await user.type(view.getByRole("textbox", { name: /versjonsnavn/i }), "2026")
  await user.click(view.getByRole("button", { name: "Lagre" }))

  await waitFor(() =>
    assert.equal(
      calls.some(({ method }) => method === "POST"),
      true,
    ),
  )
  assert.deepEqual(notices, [])
  resolveRefresh()
  await waitFor(() => assert.deepEqual(notices, ["Versjonen er opprettet."]))
})

test("version source upload waits for its list refresh before showing a 409 conflict", async () => {
  let resolveRefresh!: () => void
  let refreshStarted = false
  const refresh = new Promise<void>((resolve) => {
    resolveRefresh = resolve
  })
  const sourceFile = new originalFile(["<style />"], "style.xml", { type: "application/xml" })
  class SourceFormData extends dom.FormData {
    override get(name: string): ReturnType<typeof dom.FormData.prototype.get> {
      return name === "file"
        ? (sourceFile as unknown as ReturnType<typeof dom.FormData.prototype.get>)
        : super.get(name)
    }
  }
  Object.defineProperty(globalThis, "FormData", { value: SourceFormData, configurable: true })
  globalThis.fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const path = new URL(request.url).pathname
    if (path === "/api/v1/auth/csrf") {
      return Response.json({ token: "csrf-token", headerName: "X-CSRF-TOKEN" })
    }
    if (path.endsWith("/versions/version-1/source")) {
      return Response.json({ detail: "Source already exists" }, { status: 409 })
    }
    throw new Error(`Unexpected request: ${request.method} ${path}`)
  }
  const view = render(
    createElement(
      VersionAdminDialogs,
      defaults(
        {
          kind: "uploadSource" as const,
          guideline: {
            id: "collection-1",
            name: "Test collection",
            beverageType: "BEER" as const,
            versions: [],
            isDefault: false as const,
          },
          snapshot: { etag: "version-etag", version: { id: "version-1", label: "2026", categories: [] } },
        },
        {
          refreshLists: () => {
            refreshStarted = true
            return refresh
          },
        },
      ),
    ),
  )
  const user = userEvent.setup()
  await user.upload(view.getByLabelText(/typedefinisjonsfil/i), sourceFile)
  const dialog = view.getByRole("dialog", { name: "Last opp originalfil" })
  const uploaded = new FormData(dialog.querySelector("form") as HTMLFormElement).get("file")
  assert.equal(uploaded instanceof File, true)
  assert.equal((uploaded as File).size > 0, true)
  await user.click(view.getByRole("button", { name: "Lagre kildegrunnlag" }))

  await waitFor(() => assert.equal(refreshStarted, true))
  assert.equal(dialog.querySelector("form")?.getAttribute("aria-busy"), "true")
  assert.equal(view.queryByRole("alert"), null)
  resolveRefresh()
  await waitFor(() => assert.equal(view.getByRole("alert").textContent, "Denne versjonen har allerede en originalfil."))
})
