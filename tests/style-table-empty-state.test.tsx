import { readFile } from "node:fs/promises"

import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeAll, expect, test } from "vitest"

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"
import type { StyleCategoryData } from "../src/types"

beforeAll(async () => {
  const catalog = JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown
  installMessages("nb", catalog)
  setLanguage("nb")
})

afterEach(cleanup)

test("shows the search-specific empty state when no styles match", async () => {
  const { StyleTable } = await import("../src/features/style-guidelines/StyleTable")
  const categories = [
    { number: 1, name: "Lager", styles: [{ code: "1A", name: "Pilsner" }] },
  ] as unknown as StyleCategoryData[]

  render(<StyleTable categories={categories} category="" selected="" onCategory={() => {}} onSelect={() => {}} />)
  await userEvent.setup().type(screen.getByRole("searchbox"), "porter")

  expect(screen.getByText("Fant ingen stiler som matcher søket.")).toBeTruthy()
  expect(screen.queryByText("Fant ingen stiler.")).toBeNull()
})
