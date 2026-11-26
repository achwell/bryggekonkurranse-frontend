import assert from "node:assert/strict"
import { after, before, test } from "node:test"

import { JSDOM } from "jsdom"
import { createElement } from "react"
import { createServer } from "vite"

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" })
globalThis.window = dom.window
globalThis.document = dom.window.document
globalThis.localStorage = dom.window.localStorage
Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true })
globalThis.HTMLElement = dom.window.HTMLElement
globalThis.IS_REACT_ACT_ENVIRONMENT = true

let server
let DateInput
let setLanguage
let render
let cleanup
let userEvent

before(async () => {
  ;({ render, cleanup } = await import("@testing-library/react"))
  ;({ default: userEvent } = await import("@testing-library/user-event"))
  server = await createServer({
    server: { middlewareMode: true, preTransformRequests: false, ws: false },
    appType: "custom",
  })
  const { installMessages } = await server.ssrLoadModule("/src/i18n/messages.ts")
  for (const language of ["en", "nb"]) {
    const catalog = await server.ssrLoadModule(`/src/i18n/${language}.ts`)
    installMessages(language, catalog[language])
  }
  ;({ DateInput } = await server.ssrLoadModule("/src/shared/forms/DateInput.tsx"))
  ;({ setLanguage } = await server.ssrLoadModule("/src/i18n/language.ts"))
})

after(async () => {
  cleanup()
  await server?.close()
  dom.window.close()
})

for (const [language, label, initial, dateLabel, nextMonth, invalid] of [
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
]) {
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
    const input = view.getByRole("textbox", { name: fieldLabel })
    assert.match(input.labels[0].textContent, /\*$/)
    const button = view.getByRole("button", { name: label })
    assert.equal(input.value, initial)
    assert.equal(input.placeholder, language === "nb" ? "DD.MM.ÅÅÅÅ" : "DD/MM/YYYY")
    assert.equal(view.queryByText(input.placeholder), null)
    assert.equal(new dom.window.FormData(form).get("date"), "2026-11-24")
    await user.click(button)
    assert.equal(button.getAttribute("aria-expanded"), "true")
    assert.ok(view.getByRole("button", { name: nextMonth }))
    await user.click(view.getByRole("button", { name: dateLabel }))
    assert.equal(new dom.window.FormData(form).get("date"), "2026-11-25")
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
    assert.equal(new dom.window.FormData(form).get("date"), "2024-02-29")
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
  const input = view.getByRole("textbox", { name: "Date" })
  assert.doesNotMatch(input.labels[0].textContent, /\*/)
  await user.clear(input)
  assert.equal(form.checkValidity(), true)
  assert.equal(new dom.window.FormData(form).get("date"), "")
  await user.type(input, "31/04/2026")
  assert.equal(form.checkValidity(), false)
  await user.clear(input)
  assert.equal(form.checkValidity(), true)
  cleanup()
})
