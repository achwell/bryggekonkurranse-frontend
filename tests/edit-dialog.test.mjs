import assert from "node:assert/strict"
import { test } from "node:test"

import { JSDOM } from "jsdom"
import { createElement } from "react"
import { createServer } from "vite"

import { readCatalog } from "../scripts/message-catalogs.mjs"

test("EditDialog validates native required, email and number constraints before submit", async (context) => {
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
  // oxlint-disable-next-line frontend-style/arrow-functions
  dom.window.HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  // oxlint-disable-next-line frontend-style/arrow-functions
  dom.window.HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  context.after(() => dom.window.close())

  const { render, cleanup, waitFor } = await import("@testing-library/react")
  const { default: userEvent } = await import("@testing-library/user-event")
  context.after(cleanup)
  const server = await createServer({
    server: { middlewareMode: true, preTransformRequests: false, ws: false },
    appType: "custom",
  })
  context.after(() => server.close())
  const { installMessages } = await server.ssrLoadModule("/src/i18n/messages.ts")
  installMessages("nb", await readCatalog("nb"))
  const { EditDialog } = await server.ssrLoadModule("/src/shared/forms/EditDialog.tsx")
  const onSubmit = context.mock.fn(async () => {})
  const onClose = context.mock.fn()
  const view = render(
    createElement(
      EditDialog,
      { title: "Test skjema", submitLabel: "Lagre", onSubmit, onClose },
      createElement("label", null, "Navn", createElement("input", { name: "name", required: true })),
      createElement("label", null, "E-post", createElement("input", { name: "email", type: "email", required: true })),
      createElement(
        "label",
        null,
        "Antall",
        createElement("input", { name: "count", type: "number", min: "1", max: "5", step: "2", required: true }),
      ),
      createElement(
        "label",
        null,
        "Kode",
        createElement("input", { name: "code", minLength: 3, maxLength: 5, pattern: "[A-Z]+", required: true }),
      ),
      createElement(
        "label",
        null,
        "Godta vilkår",
        createElement("input", { name: "terms", type: "checkbox", required: true }),
      ),
      createElement(
        "fieldset",
        null,
        createElement("legend", null, "Foretrukket dag"),
        createElement(
          "label",
          null,
          "Lørdag",
          createElement("input", { name: "day", type: "radio", value: "sat", required: true }),
        ),
        createElement(
          "label",
          null,
          "Søndag",
          createElement("input", { name: "day", type: "radio", value: "sun", required: true }),
        ),
      ),
      createElement(
        "label",
        null,
        "Kategorier",
        createElement(
          "select",
          { name: "categories", multiple: true },
          createElement("option", { value: "ale" }, "Ale"),
          createElement("option", { value: "lager" }, "Lager"),
          createElement("option", { value: "stout" }, "Stout"),
        ),
      ),
    ),
  )
  const user = userEvent.setup()
  const field = (name) => view.container.querySelector(`[name="${name}"]`)
  const replace = async (input, value) => {
    await user.clear(input)
    await user.type(input, value)
  }

  await replace(field("name"), "Test")
  await replace(field("code"), "ab")
  await replace(field("email"), "invalid")
  await replace(field("count"), "2")
  await user.click(view.getByRole("button", { name: "Lagre" }))
  await view.findByText("Skriv inn en gyldig e-postadresse.")
  await waitFor(() => assert.equal(field("code").getAttribute("aria-invalid"), "true"))
  await waitFor(() => assert.equal(field("terms").getAttribute("aria-invalid"), "true"))
  await waitFor(() => assert.equal(field("day").getAttribute("aria-invalid"), "true"))
  assert.equal(onSubmit.mock.callCount(), 0)

  await replace(field("email"), "test@example.test")
  await replace(field("count"), "2")
  await replace(field("code"), "abc")
  await user.click(field("terms"))
  await user.click(field("day"))
  await user.click(view.getByRole("button", { name: "Lagre" }))
  await waitFor(() => assert.equal(field("code").getAttribute("aria-invalid"), "true"))
  assert.equal(onSubmit.mock.callCount(), 0)

  await replace(field("code"), "ABC")
  const select = field("categories")
  await user.selectOptions(select, ["ale", "stout"])
  await replace(field("count"), "5")
  await user.click(view.getByRole("button", { name: "Lagre" }))
  await waitFor(() => assert.equal(onSubmit.mock.callCount(), 1))
  const [data] = onSubmit.mock.calls[0].arguments
  assert.equal(data.get("name"), "Test")
  assert.equal(data.get("email"), "test@example.test")
  assert.equal(data.get("count"), "5")
  assert.equal(data.get("code"), "ABC")
  assert.equal(data.get("terms"), "on")
  assert.equal(data.get("day"), "sat")
  assert.deepEqual(data.getAll("categories"), ["ale", "stout"])
  assert.equal(onClose.mock.callCount(), 1)
})
