import { readFile } from "node:fs/promises"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createElement } from "react"
import { MemoryRouter, Outlet, Route, Routes } from "react-router"
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest"

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"

const { profileRequest, ApiRequestError } = vi.hoisted(() => {
  class MockApiRequestError extends Error {
    readonly status: number
    constructor(status: number) {
      super(`Request failed with status ${status}`)
      this.status = status
    }
  }
  return { profileRequest: vi.fn(), ApiRequestError: MockApiRequestError }
})
vi.mock("../src/api/client", () => ({ ApiRequestError, profile: profileRequest, logout: vi.fn() }))

let Layout: typeof import("../src/app/Layout").Layout

beforeAll(async () => {
  installMessages(
    "nb",
    JSON.parse(await readFile(`${process.cwd()}/../backend/src/main/resources/i18n/nb.json`, "utf8")),
  )
  ;({ Layout } = await import("../src/app/Layout"))
})

beforeEach(() => setLanguage("nb"))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test("shows progress and disables retry while the session check is retried", async () => {
  let rejectProfile: ((reason?: unknown) => void) | undefined
  profileRequest.mockReturnValueOnce(
    new Promise((_, reject) => {
      rejectProfile = reject
    }),
  )
  let resolveRetry!: (result: { data: null }) => void
  profileRequest.mockReturnValueOnce(
    new Promise((resolve) => {
      resolveRetry = resolve
    }),
  )
  render(
    createElement(
      QueryClientProvider,
      { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
      createElement(
        MemoryRouter,
        null,
        createElement(
          Routes,
          null,
          createElement(
            Route,
            { element: createElement(Layout) },
            createElement(Route, { path: "*", element: createElement(Outlet) }),
          ),
        ),
      ),
    ),
  )
  expect((await screen.findByRole("status")).textContent).toContain("Sjekker innlogging")
  await waitFor(() => expect(profileRequest).toHaveBeenCalledTimes(1))
  if (!rejectProfile) throw new Error("Profile request was not initialized")
  rejectProfile(new Error("Network error"))
  const retry = await screen.findByRole("button", { name: "Prøv igjen" })
  await userEvent.setup().click(retry)
  await waitFor(() => expect(profileRequest).toHaveBeenCalledTimes(2))
  expect((await screen.findByRole("button", { name: "Prøv igjen" })).hasAttribute("disabled")).toBe(true)
  const status = await screen.findByRole("status")
  expect(status.textContent).toContain("Sjekker innlogging")
  expect(status.querySelector(".animate-spin")).toBeTruthy()

  resolveRetry({ data: null })
  await waitFor(() => expect(screen.queryByRole("button", { name: "Prøv igjen" })).toBeNull())
  expect(screen.queryByRole("status")).toBeNull()
})
