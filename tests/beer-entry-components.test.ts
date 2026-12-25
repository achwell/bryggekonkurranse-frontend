// @vitest-environment node

import assert from "node:assert/strict"

import { Window } from "happy-dom"
import { createElement } from "react"
import { createServer } from "vite"
import { onTestFinished, test, vi } from "vitest"

import { readCatalog } from "../scripts/message-catalogs.mjs"

const setup = async () => {
  const dom = new Window({ url: "http://localhost" })
  Object.defineProperty(globalThis, "window", { value: dom, configurable: true })
  Object.defineProperty(globalThis, "document", { value: dom.document, configurable: true, writable: true })
  globalThis.localStorage = dom.localStorage
  Object.defineProperty(globalThis, "navigator", { value: dom.navigator, configurable: true })
  for (const name of [
    "Element",
    "HTMLElement",
    "HTMLInputElement",
    "HTMLSelectElement",
    "HTMLTextAreaElement",
    "Node",
  ] as const)
    Object.defineProperty(globalThis, name, { value: dom[name], configurable: true })
  const { render, cleanup } = await import("@testing-library/react")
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
  const { EntryStyleSelector } = await server.ssrLoadModule("/src/features/competitions/EntryStyleSelector.tsx")
  const { EntryProductionDetails } = await server.ssrLoadModule("/src/features/competitions/EntryProductionDetails.tsx")
  const { measurements } = await server.ssrLoadModule("/src/features/competitions/BeerEntryEditor.tsx")
  const { InputError } = await server.ssrLoadModule("/src/shared/forms/EditDialog.tsx")
  return { EntryStyleSelector, EntryProductionDetails, measurements, InputError, render, userEvent }
}

test("EntryStyleSelector searches grouped styles and reports selection", async () => {
  const { EntryStyleSelector, render, userEvent } = await setup()
  const onSelect = vi.fn<(id: string) => void>()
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
      retry: async () => {},
      selectedStyleId: "",
      onSelect,
    }),
  )
  const user = userEvent.setup()
  assert.equal((view.getByRole("option", { name: /Porter/ }) as HTMLOptionElement).value, "porter")
  assert.equal((view.getByRole("option", { name: /Pilsner/ }) as HTMLOptionElement).value, "pilsner")

  await user.type(view.getByRole("searchbox"), "porter")
  assert.equal((view.getByRole("option", { name: /Porter/ }) as HTMLOptionElement).value, "porter")
  assert.equal(view.queryByRole("option", { name: /Pilsner/ }), null)

  await user.selectOptions(view.getByRole("combobox"), "porter")
  assert.equal(onSelect.mock.calls[0][0], "porter")
})

test("EntryStyleSelector keeps the current style available when it is missing from options", async () => {
  const { EntryStyleSelector, render } = await setup()
  const view = render(
    createElement(EntryStyleSelector, {
      styles: [],
      isFetching: false,
      isError: false,
      retry: async () => {},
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

  assert.equal((view.getByRole("option", { name: /Utgått stil/ }) as HTMLOptionElement).value, "retired")
})

test("EntryProductionDetails renders beer measurements and style ranges", async () => {
  const { EntryProductionDetails, render } = await setup()
  const view = render(
    createElement(EntryProductionDetails, {
      beverageType: "BEER",
      required: true,
      entry: { abv: 5.2, ibu: 35, ebc: 20, brewDate: "2026-01-02" },
      selectedStyle: { abvMin: 4, abvMax: 6, ibuMin: 20, ibuMax: 50, ebcMin: 10, ebcMax: 30 },
    }),
  )

  assert.equal((view.getByRole("spinbutton", { name: /ABV/ }) as HTMLInputElement).value, "5.2")
  assert.equal((view.getByRole("spinbutton", { name: /IBU/ }) as HTMLInputElement).value, "35")
  assert.equal((view.getByRole("spinbutton", { name: /EBC/ }) as HTMLInputElement).value, "20")
  const brewDate = view.container.querySelector<HTMLInputElement>('[placeholder="DD.MM.ÅÅÅÅ"]')
  assert.ok(brewDate)
  assert.equal(brewDate.value, "02.01.2026")
  assert.equal(view.queryByLabelText(/Produksjonsdato/), null)
})

test("EntryProductionDetails renders cider production fields", async () => {
  const { EntryProductionDetails, render } = await setup()
  const view = render(
    createElement(EntryProductionDetails, {
      beverageType: "CIDER",
      required: false,
      entry: { productionDate: "2026-02-03", sweetness: "SEMI_DRY", carbonation: "SPARKLING" },
    }),
  )

  const productionDate = view.container.querySelector<HTMLInputElement>('[name="productionDate"]')
  assert.ok(productionDate)
  assert.equal(productionDate.value, "2026-02-03")
  assert.equal((view.getByRole("combobox", { name: /Sødme/ }) as HTMLSelectElement).value, "SEMI_DRY")
  assert.equal((view.getByRole("combobox", { name: /Karbonering/ }) as HTMLSelectElement).value, "SPARKLING")
  assert.equal(view.queryByRole("spinbutton", { name: /IBU/ }), null)
})

test("measurements rejects invalid cider sweetness and carbonation values", async () => {
  const { measurements, InputError } = await setup()
  for (const [field, value] of [
    ["sweetness", "INVALID_SWEETNESS"],
    ["carbonation", "INVALID_CARBONATION"],
  ]) {
    const form = new FormData()
    form.set("abv", "6.2")
    form.set("productionDate", "2026-02-03")
    form.set("sweetness", field === "sweetness" ? value : "SEMI_DRY")
    form.set("carbonation", field === "carbonation" ? value : "SPARKLING")
    assert.throws(() => measurements(form, false, true), InputError, `${field} should be validated`)
  }
})
