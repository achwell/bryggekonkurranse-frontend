import assert from "node:assert/strict"
import { test } from "node:test"

import { JSDOM } from "jsdom"
import { createElement } from "react"
import { createServer } from "vite"

import { readCatalog } from "../scripts/message-catalogs.mjs"

const setup = async (context) => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" })
  globalThis.window = dom.window
  globalThis.document = dom.window.document
  globalThis.localStorage = dom.window.localStorage
  Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true })
  for (const name of ["Element", "HTMLElement", "HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement", "Node"])
    globalThis[name] = dom.window[name]
  context.after(() => dom.window.close())

  const { render, cleanup } = await import("@testing-library/react")
  const { default: userEvent } = await import("@testing-library/user-event")
  context.after(cleanup)
  const server = await createServer({
    server: { middlewareMode: true, preTransformRequests: false, ws: false },
    appType: "custom",
  })
  context.after(() => server.close())
  const { installMessages } = await server.ssrLoadModule("/src/i18n/messages.ts")
  installMessages("nb", await readCatalog("nb"))
  const { EntryStyleSelector } = await server.ssrLoadModule("/src/features/competitions/EntryStyleSelector.tsx")
  const { EntryProductionDetails } = await server.ssrLoadModule("/src/features/competitions/EntryProductionDetails.tsx")
  return { EntryStyleSelector, EntryProductionDetails, render, userEvent }
}

test("EntryStyleSelector searches grouped styles and reports selection", async (context) => {
  const { EntryStyleSelector, render, userEvent } = await setup(context)
  const onSelect = context.mock.fn()
  const styles = [
    {
      styleId: "porter",
      versionId: "v1",
      guidelineName: "Norsk",
      versionLabel: "2026",
      categoryNumber: 10,
      categoryName: "Mørk øl",
      code: "10A",
      name: "Porter",
      beverageType: "BEER",
    },
    {
      styleId: "pilsner",
      versionId: "v1",
      guidelineName: "Norsk",
      versionLabel: "2026",
      categoryNumber: 1,
      categoryName: "Lys øl",
      code: "1A",
      name: "Pilsner",
      beverageType: "BEER",
    },
  ]
  const view = render(
    createElement(EntryStyleSelector, {
      styles,
      isFetching: false,
      isError: false,
      retry: () => {},
      selectedStyleId: "",
      onSelect,
    }),
  )
  const user = userEvent.setup()
  assert.equal(view.getByRole("option", { name: /Porter/ }).value, "porter")
  assert.equal(view.getByRole("option", { name: /Pilsner/ }).value, "pilsner")

  await user.type(view.getByRole("searchbox"), "porter")
  assert.equal(view.getByRole("option", { name: /Porter/ }).value, "porter")
  assert.equal(view.queryByRole("option", { name: /Pilsner/ }), null)

  await user.selectOptions(view.getByRole("combobox"), "porter")
  assert.equal(onSelect.mock.calls[0].arguments[0], "porter")
})

test("EntryStyleSelector keeps the current style available when it is missing from options", async (context) => {
  const { EntryStyleSelector, render } = await setup(context)
  const view = render(
    createElement(EntryStyleSelector, {
      styles: [],
      isFetching: false,
      isError: false,
      retry: () => {},
      entryStyle: {
        styleId: "retired",
        versionId: "old",
        guidelineName: "Eldre samling",
        versionLabel: "2020",
        categoryNumber: 1,
        categoryName: "Lys øl",
        code: "1A",
        name: "Utgått stil",
      },
      selectedStyleId: "retired",
      onSelect: () => {},
    }),
  )

  assert.equal(view.getByRole("option", { name: /Utgått stil/ }).value, "retired")
})

test("EntryProductionDetails renders beer measurements and style ranges", async (context) => {
  const { EntryProductionDetails, render } = await setup(context)
  const view = render(
    createElement(EntryProductionDetails, {
      beverageType: "BEER",
      required: true,
      entry: { abv: 5.2, ibu: 35, ebc: 20, brewDate: "2026-01-02" },
      selectedStyle: { abvMin: 4, abvMax: 6, ibuMin: 20, ibuMax: 50, ebcMin: 10, ebcMax: 30 },
    }),
  )

  assert.equal(view.getByRole("spinbutton", { name: /ABV/ }).value, "5.2")
  assert.equal(view.getByRole("spinbutton", { name: /IBU/ }).value, "35")
  assert.equal(view.getByRole("spinbutton", { name: /EBC/ }).value, "20")
  assert.equal(view.container.querySelector('[placeholder="DD.MM.ÅÅÅÅ"]').value, "02.01.2026")
  assert.equal(view.queryByLabelText(/Produksjonsdato/), null)
})

test("EntryProductionDetails renders cider production fields", async (context) => {
  const { EntryProductionDetails, render } = await setup(context)
  const view = render(
    createElement(EntryProductionDetails, {
      beverageType: "CIDER",
      required: false,
      entry: { productionDate: "2026-02-03", sweetness: "SEMI_DRY", carbonation: "SPARKLING" },
    }),
  )

  assert.equal(view.container.querySelector('[name="productionDate"]').value, "2026-02-03")
  assert.equal(view.getByRole("combobox", { name: /Sødme/ }).value, "SEMI_DRY")
  assert.equal(view.getByRole("combobox", { name: /Karbonering/ }).value, "SPARKLING")
  assert.equal(view.queryByRole("spinbutton", { name: /IBU/ }), null)
})
