import { readFile } from "node:fs/promises"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"

installMessages("nb", JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown)
setLanguage("nb")
const { BeerEntryEditor } = await import("../src/features/competitions/BeerEntryEditor")

beforeEach(() => {
  // oxlint-disable-next-line frontend-style/arrow-functions
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  // oxlint-disable-next-line frontend-style/arrow-functions
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test("keeps retry disabled and shows progress while style fields reload", async () => {
  let fieldRequests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const path = new URL(request.url).pathname
    if (path.endsWith("/entries/styles")) {
      return Response.json([
        {
          styleId: "style-1",
          versionId: "version-1",
          guidelineName: "Samling",
          versionLabel: "2026",
          categoryNumber: 1,
          categoryName: "Lys øl",
          code: "1A",
          name: "Pilsner",
          beverageType: "BEER",
        },
      ])
    }
    if (path.endsWith("/entries/styles/style-1/fields")) {
      fieldRequests++
      if (fieldRequests === 1) return Response.json({ message: "Temporary failure" }, { status: 503 })
      return new Promise<Response>((resolve) => {
        resolveRetry = resolve
      })
    }
    throw new Error(`Unexpected request: ${request.method} ${path}`)
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={queryClient}>
      <BeerEntryEditor
        competitionId="competition-1"
        onSave={async () => {}}
        onClose={() => {}}
      />
    </QueryClientProvider>,
  )

  await user.selectOptions(await screen.findByRole("combobox", { name: /Velg stil/ }), "style-1")
  const retryButton = (await screen.findByRole("button", { name: "Prøv igjen" })) as HTMLButtonElement
  await user.click(retryButton)

  expect(retryButton.disabled).toBe(true)
  const status = await screen.findByRole("status")
  expect(status.textContent).toContain("Laster stilspesifikke felt")
  expect(status.querySelector(".animate-spin")).toBeTruthy()
  expect(fieldRequests).toBe(2)

  resolveRetry?.(Response.json({ fields: [], baseStyles: [] }))
  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
})
