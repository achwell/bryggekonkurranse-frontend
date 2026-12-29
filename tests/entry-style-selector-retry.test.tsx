import { readFile } from "node:fs/promises"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { afterEach, expect, test, vi } from "vitest"

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"
import { entryStyleKeys, useEntryStylesQuery } from "../src/features/competitions/beerEntriesApi"

installMessages("nb", JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown)
setLanguage("nb")
const { EntryStyleSelector } = await import("../src/features/competitions/EntryStyleSelector")

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test("keeps style retry disabled and shows progress while styles reload", async () => {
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
      <EntryStyleSelector
        isFetching={isFetching}
        isError={isError}
        retry={retry}
        selectedStyleId=""
        onSelect={() => {}}
      />
    )
  }
  const user = userEvent.setup()
  render(<RetryHarness />)

  const retryButton = (await screen.findByRole("button", { name: "Prøv igjen" })) as HTMLButtonElement
  await user.click(retryButton)

  expect(retryButton.disabled).toBe(true)
  const status = await screen.findByRole("status")
  expect(status.textContent).toContain("Laster stiler")
  expect(status.querySelector(".animate-spin")).toBeTruthy()

  finishRetry?.()
  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
})

test("hides the empty style state after a 503 until retry succeeds", async () => {
  let requests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    if (new URL(request.url).pathname.endsWith("/entries/styles")) {
      requests++
      if (requests === 2) return Response.json({ message: "Temporary failure" }, { status: 503 })
      if (requests === 3) return new Promise<Response>((resolve) => (resolveRetry = resolve))
      return Response.json([])
    }
    throw new Error(`Unexpected request: ${request.method} ${new URL(request.url).pathname}`)
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const QueryBoundSelector = () => {
    const query = useEntryStylesQuery("competition-1")
    return (
      <EntryStyleSelector
        styles={query.data}
        isFetching={query.isFetching}
        isError={query.isError}
        retry={query.refetch}
        selectedStyleId=""
        onSelect={() => {}}
      />
    )
  }
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={queryClient}>
      <QueryBoundSelector />
    </QueryClientProvider>,
  )

  const emptyMessage = "Konkurransen har ingen stiler tilgjengelig for påmelding."
  expect(await screen.findByText(emptyMessage)).toBeTruthy()
  await queryClient.invalidateQueries({ queryKey: entryStyleKeys.list("competition-1") })
  expect(await screen.findByText("Kunne ikke hente stilene.")).toBeTruthy()
  expect(screen.queryByText(emptyMessage)).toBeNull()

  await user.click(screen.getByRole("button", { name: "Prøv igjen" }))
  expect((await screen.findByRole("status")).textContent).toContain("Laster stiler")
  expect(requests).toBe(3)
  resolveRetry?.(Response.json([]))

  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
  expect(screen.getByText(emptyMessage)).toBeTruthy()
})

test("hides the no-search-match state after a 503 refresh and restores it after retry", async () => {
  let requests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    if (new URL(request.url).pathname.endsWith("/entries/styles")) {
      requests++
      if (requests === 2) return Response.json({ message: "Temporary failure" }, { status: 503 })
      if (requests === 3) return new Promise<Response>((resolve) => (resolveRetry = resolve))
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
    throw new Error(`Unexpected request: ${request.method} ${new URL(request.url).pathname}`)
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const user = userEvent.setup()
  const QueryBoundSelector = () => {
    const query = useEntryStylesQuery("competition-1")
    return (
      <EntryStyleSelector
        styles={query.data}
        isFetching={query.isFetching}
        isError={query.isError}
        retry={query.refetch}
        selectedStyleId=""
        onSelect={() => {}}
      />
    )
  }
  render(
    <QueryClientProvider client={queryClient}>
      <QueryBoundSelector />
    </QueryClientProvider>,
  )

  const noMatch = "Fant ingen stiler som matcher søket."
  await user.type(await screen.findByRole("searchbox"), "ukjent")
  expect(await screen.findByText(noMatch)).toBeTruthy()
  await queryClient.invalidateQueries({ queryKey: entryStyleKeys.list("competition-1") })
  expect(await screen.findByText("Kunne ikke hente stilene.")).toBeTruthy()
  expect(screen.queryByText(noMatch)).toBeNull()

  await user.click(screen.getByRole("button", { name: "Prøv igjen" }))
  expect(requests).toBe(3)
  resolveRetry?.(
    Response.json([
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
    ]),
  )
  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
  expect(screen.getByText(noMatch)).toBeTruthy()
})
