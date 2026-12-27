import { readFile } from "node:fs/promises"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, test, vi } from "vitest"

import type { StyleImportPreview } from "../src/api/generated/types.gen"
import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"

installMessages("nb", JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown)
setLanguage("nb")
const { StyleImportContents } = await import("../src/features/style-guidelines/StyleImportContents")

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test("loads the previous style version only when its comparison is opened", async () => {
  let resolveVersion!: (response: Response) => void
  const versionResponse = new Promise<Response>((resolve) => {
    resolveVersion = resolve
  })
  let requests = 0
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const path = new URL(request.url).pathname
    if (path !== "/api/v1/style-guidelines/guideline-1/versions/version-1") {
      throw new Error(`Unexpected request: ${request.method} ${path}`)
    }
    requests++
    return versionResponse
  })

  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const user = userEvent.setup()
  const preview = {
    format: "XML",
    edition: "2026",
    versionLabel: "Imported version",
    categoryCount: 0,
    styleCount: 0,
    categories: [],
    versionNameInUse: false,
    previousVersion: {
      id: "version-1",
      label: "2025",
      isDefault: false,
      hasOriginalSource: true,
    },
    conflicts: [],
    revision: "revision-1",
    previousSourceAvailable: true,
  } satisfies StyleImportPreview

  render(
    <QueryClientProvider client={queryClient}>
      <StyleImportContents guidelineId="guideline-1" preview={preview} />
    </QueryClientProvider>,
  )

  expect(requests).toBe(0)
  await user.click(screen.getByText("Vis endringer fra forrige versjon (2025)"))
  await waitFor(() => expect(requests).toBe(1))
  expect(screen.queryByText("Ingen endringer i kategorier eller stiler.")).toBeNull()

  resolveVersion(Response.json({ id: "version-1", label: "2025", categories: [] }))
  expect(await screen.findByText("Ingen endringer i kategorier eller stiler.")).toBeTruthy()
  expect(requests).toBe(1)
})
