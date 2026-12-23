// @vitest-environment node

import assert from "node:assert/strict"
import { afterAll, beforeAll, test } from "vitest"

import { Window } from "happy-dom"
import { createElement } from "react"
import { createServer } from "vite"

import { readCatalog } from "../scripts/message-catalogs.mjs"
import type { Language } from "../src/i18n/language"

const dom = new Window({ url: "http://localhost" })
Object.defineProperty(globalThis, "window", { value: dom, configurable: true })
Object.defineProperty(globalThis, "document", { value: dom.document, configurable: true, writable: true })
globalThis.localStorage = dom.localStorage
Object.defineProperty(globalThis, "navigator", { value: dom.navigator, configurable: true })
Object.defineProperty(globalThis, "HTMLElement", { value: dom.HTMLElement, configurable: true, writable: true })
Object.defineProperty(globalThis, "FormData", { value: dom.FormData, configurable: true, writable: true })
globalThis.IS_REACT_ACT_ENVIRONMENT = true

let server: Awaited<ReturnType<typeof createServer>>
let DateInput: typeof import("../src/shared/forms/DateInput.tsx").DateInput
let setLanguage: typeof import("../src/i18n/language.ts").setLanguage
let render: typeof import("@testing-library/react").render
let cleanup: typeof import("@testing-library/react").cleanup
let userEvent: typeof import("@testing-library/user-event").default

beforeAll(async () => {
  ;({ render, cleanup } = await import("@testing-library/react"))
  ;({ default: userEvent } = await import("@testing-library/user-event"))
  server = await createServer({
    server: { middlewareMode: true, preTransformRequests: false, ws: false },
    appType: "custom",
  })
  const { installMessages } = await server.ssrLoadModule("/src/i18n/messages.ts")
  for (const language of ["en", "nb"]) {
    installMessages(language, await readCatalog(language))
  }
  ;({ DateInput } = await server.ssrLoadModule("/src/shared/forms/DateInput.tsx"))
  ;({ setLanguage } = await server.ssrLoadModule("/src/i18n/language.ts"))
})

afterAll(async () => {
  cleanup()
  await server?.close()
  await dom.happyDOM.close()
})

const cases: [Language, string, string, RegExp, string, string][] = [
  [
    "nb",
    "Velg dato: Dato",
    "24.11.2026",
    /25\. november 2026/,
    "Gå til neste måned",
    "Skriv inn en gyldig dato på formatet DD.MM.ÅÅÅÅ.",
  ],
  [
    "en",
    "Choose date: Date",
    "24/11/2026",
    /25 November 2026/,
    "Go to the Next Month",
    "Enter a valid date in the format DD/MM/YYYY.",
  ],
]
for (const [language, label, initial, dateLabel, nextMonth, invalid] of cases) {
  test(`date input supports ${language} calendar and ISO form values`, async () => {
    setLanguage(language)
    const user = userEvent.setup()
    const fieldLabel = language === "nb" ? "Dato" : "Date"
    const view = render(
      createElement(
        "form",
        {},
        createElement(DateInput, {
          label: fieldLabel,
          name: "date",
          defaultValue: "2026-11-24",
          required: true,
        }),
      ),
    )
    const form = view.container.querySelector("form")
    assert.ok(form)
    const input = view.getByRole("textbox", { name: fieldLabel }) as HTMLInputElement
    const labels = input.labels
    assert.ok(labels)
    const labelElement = labels.item(0)
    assert.ok(labelElement)
    assert.match(labelElement.textContent ?? "", /\*$/)
    const button = view.getByRole("button", { name: label })
    assert.equal(input.value, initial)
    assert.equal(input.placeholder, language === "nb" ? "DD.MM.ÅÅÅÅ" : "DD/MM/YYYY")
    assert.equal(view.queryByText(input.placeholder), null)
    assert.equal(new FormData(form).get("date"), "2026-11-24")
    await user.click(button)
    assert.equal(button.getAttribute("aria-expanded"), "true")
    assert.ok(view.getByRole("button", { name: nextMonth }))
    await user.click(view.getByRole("button", { name: dateLabel }))
    assert.equal(new FormData(form).get("date"), "2026-11-25")
    assert.equal(button.getAttribute("aria-expanded"), "false")
    assert.equal(document.activeElement, button)
    await user.clear(input)
    assert.equal(input.validity.valueMissing, true)
    await user.type(input, language === "nb" ? "31.02.2026" : "31/02/2026")
    assert.equal(input.validationMessage, invalid)
    assert.equal(form.checkValidity(), false)
    await user.clear(input)
    await user.type(input, language === "nb" ? "29.02.2024" : "29/02/2024")
    assert.equal(form.checkValidity(), true)
    assert.equal(new FormData(form).get("date"), "2024-02-29")
    await user.click(button)
    await user.keyboard("{Escape}")
    assert.equal(button.getAttribute("aria-expanded"), "false")
    assert.equal(document.activeElement, button)
    cleanup()
  })
}

test("optional dates may be cleared but malformed dates cannot be submitted", async () => {
  setLanguage("en")
  const user = userEvent.setup()
  const view = render(
    createElement(
      "form",
      {},
      createElement(DateInput, {
        label: "Date",
        name: "date",
        defaultValue: "2026-11-24",
      }),
    ),
  )
  const form = view.container.querySelector("form")
  assert.ok(form)
  const input = view.getByRole("textbox", { name: "Date" }) as HTMLInputElement
  const labels = input.labels
  assert.ok(labels)
  const labelElement = labels.item(0)
  assert.ok(labelElement)
  assert.doesNotMatch(labelElement.textContent ?? "", /\*/)
  await user.clear(input)
  assert.equal(form.checkValidity(), true)
  assert.equal(new FormData(form).get("date"), "")
  await user.type(input, "31/04/2026")
  assert.equal(form.checkValidity(), false)
  await user.clear(input)
  assert.equal(form.checkValidity(), true)
  cleanup()
})
