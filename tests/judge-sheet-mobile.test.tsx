import { readFile } from "node:fs/promises"

import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createElement } from "react"
import { afterEach, beforeAll, beforeEach, expect, test } from "vitest"

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"

let JudgeSheetFields: typeof import("../src/features/judging/JudgeSheet").JudgeSheetFields

beforeAll(async () => {
  installMessages(
    "nb",
    JSON.parse(await readFile(`${process.cwd()}/../backend/src/main/resources/i18n/nb.json`, "utf8")),
  )
  ;({ JudgeSheetFields } = await import("../src/features/judging/JudgeSheet"))
})
beforeEach(() => {
  setLanguage("nb")
  window.matchMedia = (query) => ({
    matches: query === "(max-width: 639px)",
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })
})
afterEach(cleanup)

test("mobile judge sheet shows progress and total, and submits fields from every step", async () => {
  const user = userEvent.setup()
  const view = render(createElement("form", null, createElement(JudgeSheetFields)))
  expect(screen.getByText(/Steg 1 av 5/)).toBeTruthy()
  const setInput = async (name: string, value: string) => {
    const input = view.container.querySelector<HTMLInputElement>(`[name="${name}"]`)
    if (!input) throw new Error(`Missing input ${name}`)
    await user.clear(input)
    await user.type(input, value)
  }
  await setInput("aromaScore", "15")
  await user.click(screen.getByRole("button", { name: "Neste steg" }))
  expect(screen.getByText(/Steg 2 av 5/)).toBeTruthy()
  await setInput("aromaDescription", "Ren aroma")
  await user.click(screen.getByRole("button", { name: "Neste steg" }))
  expect(screen.getByText(/Steg 3 av 5/)).toBeTruthy()
  await setInput("appearanceScore", "5")
  await setInput("appearanceDescription", "Klar og gyllen")
  await user.click(screen.getByRole("button", { name: "Neste steg" }))
  expect(screen.getByText(/Steg 4 av 5/)).toBeTruthy()
  await setInput("flavorScore", "25")
  await setInput("flavorDescription", "God balanse")
  await user.click(screen.getByRole("button", { name: "Neste steg" }))
  expect(screen.getByText(/Steg 5 av 5/)).toBeTruthy()
  await setInput("mouthfeelScore", "5")
  await setInput("mouthfeelDescription", "God fylde")
  await waitFor(() => expect(screen.getByText("Totalpoeng 50 av 50")).toBeTruthy())

  const form = view.container.querySelector("form")
  if (!form) throw new Error("Missing judge sheet form")
  const data = new FormData(form)
  for (const [name, value] of [
    ["aromaScore", "15"],
    ["aromaDescription", "Ren aroma"],
    ["appearanceScore", "5"],
    ["appearanceDescription", "Klar og gyllen"],
    ["flavorScore", "25"],
    ["flavorDescription", "God balanse"],
    ["mouthfeelScore", "5"],
    ["mouthfeelDescription", "God fylde"],
  ])
    expect(data.get(name)).toBe(value)
})
