// @vitest-environment node

import assert from "node:assert/strict"

import { Window } from "happy-dom"
import { createElement } from "react"
import { createServer } from "vite"
import { onTestFinished, test, vi } from "vitest"

import { readCatalog } from "../scripts/message-catalogs.mjs"

test("EditDialog validates native required, email and number constraints before submit", async () => {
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
  ] as const) {
    Object.defineProperty(globalThis, name, { value: dom[name], configurable: true })
  }
  // happy-dom currently serializes only the first option of a multiple select.
  class FormDataWithMultipleSelect extends dom.FormData {
    constructor(form?: InstanceType<typeof dom.HTMLFormElement>) {
      super(form)
      if (!form) return
      for (const select of form.querySelectorAll("select")) {
        if (!select.multiple || !select.name || select.disabled) continue
        this.delete(select.name)
        for (const option of select.selectedOptions) {
          if (!option.disabled) this.append(select.name, option.value)
        }
      }
    }
  }
  Object.defineProperty(globalThis, "FormData", { value: FormDataWithMultipleSelect, configurable: true })
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  // oxlint-disable-next-line frontend-style/arrow-functions
  dom.HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  // oxlint-disable-next-line frontend-style/arrow-functions
  dom.HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  const { render, cleanup, waitFor } = await import("@testing-library/react")
  const { default: userEvent } = await import("@testing-library/user-event")
  onTestFinished(async () => {
    cleanup()
    await dom.happyDOM.close()
  })
  const server = await createServer({
    server: { middlewareMode: true, preTransformRequests: false, ws: false },
    appType: "custom",
  })
  onTestFinished(() => server.close())
  const { installMessages } = await server.ssrLoadModule("/src/i18n/messages.ts")
  installMessages("nb", await readCatalog("nb"))
  const { EditDialog } = await server.ssrLoadModule("/src/shared/forms/EditDialog.tsx")
  const onSubmit = vi.fn(async (_data: FormData) => {})
  const onClose = vi.fn()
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
  const field = (name: string): HTMLInputElement | HTMLSelectElement => {
    const element = view.container.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`)
    assert.ok(element)
    return element
  }
  const replace = async (input: HTMLInputElement | HTMLSelectElement, value: string) => {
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
  assert.equal(onSubmit.mock.calls.length, 0)

  await replace(field("email"), "test@example.test")
  await replace(field("count"), "2")
  await replace(field("code"), "abc")
  await user.click(field("terms"))
  await user.click(field("day"))
  await user.click(view.getByRole("button", { name: "Lagre" }))
  await waitFor(() => assert.equal(field("code").getAttribute("aria-invalid"), "true"))
  assert.equal(onSubmit.mock.calls.length, 0)

  await replace(field("code"), "ABC")
  const select = field("categories")
  await user.selectOptions(select, ["ale", "stout"])
  await replace(field("count"), "5")
  await user.click(view.getByRole("button", { name: "Lagre" }))
  await waitFor(() => assert.equal(onSubmit.mock.calls.length, 1))
  const [data] = onSubmit.mock.calls[0]
  assert.equal(data.get("name"), "Test")
  assert.equal(data.get("email"), "test@example.test")
  assert.equal(data.get("count"), "5")
  assert.equal(data.get("code"), "ABC")
  assert.equal(data.get("terms"), "on")
  assert.equal(data.get("day"), "sat")
  assert.deepEqual(data.getAll("categories"), ["ale", "stout"])
  assert.equal(onClose.mock.calls.length, 1)
})
