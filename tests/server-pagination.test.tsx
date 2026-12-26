import { readFile } from "node:fs/promises"

import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, expect, test } from "vitest"

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"
import { ServerPagination } from "../src/shared/tables/ServerPagination"

const catalog = JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown
installMessages("nb", catalog)
setLanguage("nb")

afterEach(cleanup)

test("announces the current page when server pagination changes", () => {
  const view = render(<ServerPagination page={0} totalPages={3} onPageChange={() => {}} />)
  const status = screen.getByText("Side 1 av 3")

  expect(status.getAttribute("aria-live")).toBe("polite")
  expect(status.getAttribute("aria-atomic")).toBe("true")
  expect(status.textContent).toBe("Side 1 av 3")

  view.rerender(<ServerPagination page={1} totalPages={3} onPageChange={() => {}} />)
  expect(status.textContent).toBe("Side 2 av 3")
})
