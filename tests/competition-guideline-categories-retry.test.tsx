import { readFile } from "node:fs/promises"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { afterEach, expect, test, vi } from "vitest"

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"
import { styleGuidelineKeys, useStyleGuidelineOptionsQuery } from "../src/features/style-guidelines/styleGuidelinesApi"

installMessages("nb", JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown)
setLanguage("nb")
const { CompetitionGuidelineFields } = await import("../src/features/competitions/CompetitionGuidelineFields")

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test("keeps category retry disabled and shows progress while categories reload", async () => {
  let requests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    if (new URL(request.url).pathname.endsWith("/versions/version-1")) {
      requests++
      if (requests === 1) return Response.json({ message: "Temporary failure" }, { status: 503 })
      return new Promise<Response>((resolve) => {
        resolveRetry = resolve
      })
    }
    throw new Error(`Unexpected request: ${request.method} ${new URL(request.url).pathname}`)
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={queryClient}>
      <CompetitionGuidelineFields
        guidelines={[
          {
            id: "guideline-1",
            name: "Samling",
            beverageType: "BEER",
            isDefault: false,
            versions: [{ id: "version-1", label: "2026", isDefault: true, hasOriginalSource: false }],
          },
        ]}
        disabled={false}
        isFetching={false}
        isError={false}
        retry={async () => {}}
        selectedVersionId={() => "version-1"}
        setVersionId={() => {}}
        selectAll={() => {}}
        clearAll={() => {}}
      />
    </QueryClientProvider>,
  )

  const retryButton = (await screen.findByRole("button", { name: "Prøv igjen" })) as HTMLButtonElement
  await user.click(retryButton)

  expect(retryButton.disabled).toBe(true)
  const status = await screen.findByRole("status")
  expect(status.textContent).toContain("Laster hovedkategorier")
  expect(status.querySelector(".animate-spin")).toBeTruthy()
  expect(requests).toBe(2)

  resolveRetry?.(
    Response.json({ id: "version-1", label: "2026", categories: [{ number: 1, name: "Lys øl", styles: [] }] }),
  )
  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
  expect(screen.getByText("1 · Lys øl")).toBeTruthy()
})

test("hides the empty-version category state after a 503 and restores it after retry", async () => {
  let requests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    if (new URL(request.url).pathname.endsWith("/versions/version-1")) {
      requests++
      if (requests === 2) return Response.json({ message: "Temporary failure" }, { status: 503 })
      if (requests === 3) return new Promise<Response>((resolve) => (resolveRetry = resolve))
      return Response.json({ id: "version-1", label: "Tom versjon", categories: [] })
    }
    throw new Error(`Unexpected request: ${request.method} ${new URL(request.url).pathname}`)
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={queryClient}>
      <CompetitionGuidelineFields
        guidelines={[
          {
            id: "guideline-1",
            name: "Samling",
            beverageType: "BEER",
            isDefault: false,
            versions: [{ id: "version-1", label: "Tom versjon", isDefault: true, hasOriginalSource: false }],
          },
        ]}
        disabled={false}
        isFetching={false}
        isError={false}
        retry={async () => {}}
        selectedVersionId={() => "version-1"}
        setVersionId={() => {}}
        selectAll={() => {}}
        clearAll={() => {}}
      />
    </QueryClientProvider>,
  )

  const emptyMessage = "Versjonen har ingen hovedkategorier."
  expect(await screen.findByText(emptyMessage)).toBeTruthy()
  await queryClient.invalidateQueries({
    queryKey: styleGuidelineKeys.version({ guidelineId: "guideline-1", versionId: "version-1" }),
  })
  expect(await screen.findByText("Kunne ikke laste hovedkategoriene.")).toBeTruthy()
  expect(screen.queryByText(emptyMessage)).toBeNull()

  await user.click(screen.getByRole("button", { name: "Prøv igjen" }))
  expect(requests).toBe(3)
  resolveRetry?.(Response.json({ id: "version-1", label: "Tom versjon", categories: [] }))
  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
  expect(screen.getByText(emptyMessage)).toBeTruthy()
})

test("keeps loaded categories visible and disabled after a failed refresh, then updates them on retry", async () => {
  let requests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    if (new URL(request.url).pathname.endsWith("/versions/version-1")) {
      requests++
      if (requests === 2) return Response.json({ message: "Temporary failure" }, { status: 503 })
      if (requests === 3) return new Promise<Response>((resolve) => (resolveRetry = resolve))
      return Response.json({
        id: "version-1",
        label: "2026",
        categories: [
          { number: 1, name: "Lys øl", styles: [] },
          { number: 2, name: "Mørk øl", styles: [] },
        ],
      })
    }
    throw new Error(`Unexpected request: ${request.method} ${new URL(request.url).pathname}`)
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={queryClient}>
      <CompetitionGuidelineFields
        guidelines={[
          {
            id: "guideline-1",
            name: "Samling",
            beverageType: "BEER",
            isDefault: false,
            versions: [{ id: "version-1", label: "2026", isDefault: true, hasOriginalSource: false }],
          },
        ]}
        disabled={false}
        isFetching={false}
        isError={false}
        retry={async () => {}}
        selectedVersionId={() => "version-1"}
        setVersionId={() => {}}
        selectAll={() => {}}
        clearAll={() => {}}
      />
    </QueryClientProvider>,
  )

  const darkBeer = (await screen.findByRole("checkbox", { name: "2 · Mørk øl" })) as HTMLInputElement
  await user.click(darkBeer)
  expect(darkBeer.checked).toBe(false)

  await queryClient.invalidateQueries({
    queryKey: styleGuidelineKeys.version({ guidelineId: "guideline-1", versionId: "version-1" }),
  })

  expect(await screen.findByText("Kunne ikke laste hovedkategoriene.")).toBeTruthy()
  expect(screen.getByRole("checkbox", { name: "2 · Mørk øl" })).toBe(darkBeer)
  expect(darkBeer.checked).toBe(false)
  expect(darkBeer.closest("fieldset")?.disabled).toBe(true)

  const retryButton = screen.getByRole("button", { name: "Prøv igjen" }) as HTMLButtonElement
  await user.click(retryButton)
  expect(retryButton.disabled).toBe(true)
  expect(darkBeer.closest("fieldset")?.disabled).toBe(true)
  expect(requests).toBe(3)

  resolveRetry?.(
    Response.json({
      id: "version-1",
      label: "2026",
      categories: [
        { number: 1, name: "Lys øl", styles: [] },
        { number: 3, name: "Ny kategori", styles: [] },
      ],
    }),
  )
  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
  expect(screen.getByRole("checkbox", { name: "3 · Ny kategori" })).toBeTruthy()
  expect(screen.queryByRole("checkbox", { name: "2 · Mørk øl" })).toBeNull()
  expect(screen.getByRole("checkbox", { name: "3 · Ny kategori" }).closest("fieldset")?.disabled).toBe(false)
})

test("hides the empty collection state after a 503 until a retry succeeds", async () => {
  let requests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    if (new URL(request.url).pathname === "/api/v1/style-guidelines") {
      requests++
      if (requests === 2) return Response.json({ message: "Temporary failure" }, { status: 503 })
      if (requests === 3) return new Promise<Response>((resolve) => (resolveRetry = resolve))
      return Response.json([])
    }
    throw new Error(`Unexpected request: ${request.method} ${new URL(request.url).pathname}`)
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const QueryBoundGuidelineFields = () => {
    const query = useStyleGuidelineOptionsQuery()
    return (
      <CompetitionGuidelineFields
        guidelines={query.data}
        disabled={false}
        isFetching={query.isFetching}
        isError={query.isError}
        retry={query.refetch}
        selectedVersionId={() => ""}
        setVersionId={() => {}}
        selectAll={() => {}}
        clearAll={() => {}}
      />
    )
  }
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={queryClient}>
      <QueryBoundGuidelineFields />
    </QueryClientProvider>,
  )

  expect(await screen.findByText("Det finnes ingen samlinger ennå.")).toBeTruthy()
  await queryClient.invalidateQueries({ queryKey: styleGuidelineKeys.options() })
  expect(await screen.findByText("Kunne ikke hente typedefinisjonene.")).toBeTruthy()
  expect(screen.queryByText("Det finnes ingen samlinger ennå.")).toBeNull()

  await user.click(screen.getByRole("button", { name: "Prøv igjen" }))
  expect((await screen.findByRole("status")).textContent).toContain("Laster samlinger og versjoner")
  expect(requests).toBe(3)
  resolveRetry?.(Response.json([]))

  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
  expect(screen.getByText("Det finnes ingen samlinger ennå.")).toBeTruthy()
})

test("keeps guideline retry disabled and shows progress while the list reloads", async () => {
  let finishRetry: (() => void) | undefined
  const RetryHarness = () => {
    const [isFetching, setIsFetching] = useState(false)
    const [isError, setIsError] = useState(true)
    const retry = () => {
      setIsFetching(true)
      return new Promise<void>((resolve) => {
        finishRetry = () => {
          setIsFetching(false)
          setIsError(false)
          resolve()
        }
      })
    }
    return (
      <CompetitionGuidelineFields
        disabled={false}
        isFetching={isFetching}
        isError={isError}
        retry={retry}
        selectedVersionId={() => ""}
        setVersionId={() => {}}
        selectAll={() => {}}
        clearAll={() => {}}
      />
    )
  }
  const user = userEvent.setup()
  render(<RetryHarness />)

  const retryButton = (await screen.findByRole("button", { name: "Prøv igjen" })) as HTMLButtonElement
  await user.click(retryButton)

  expect(retryButton.disabled).toBe(true)
  const status = await screen.findByRole("status")
  expect(status.textContent).toContain("Laster samlinger og versjoner")
  expect(status.querySelector(".animate-spin")).toBeTruthy()

  finishRetry?.()
  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
})
