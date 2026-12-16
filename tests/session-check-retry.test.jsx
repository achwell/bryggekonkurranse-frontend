import { readFile } from "node:fs/promises"

import { configureStore } from "@reduxjs/toolkit"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createElement } from "react"
import { Provider } from "react-redux"
import { MemoryRouter, Outlet, Route, Routes } from "react-router"
// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest"

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"

const profileRequest = vi.hoisted(() => vi.fn())
vi.mock("../src/api/client", () => ({ profile: profileRequest, logout: vi.fn() }))

let authApi
let Layout

beforeAll(async () => {
  installMessages(
    "nb",
    JSON.parse(await readFile(`${process.cwd()}/../backend/src/main/resources/i18n/nb.json`, "utf8")),
  )
  ;({ authApi } = await import("../src/features/auth/sessionApi"))
  ;({ Layout } = await import("../src/app/Layout"))
})

beforeEach(() => setLanguage("nb"))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test("Prøv igjen starter en ny øktsjekk etter feil", async () => {
  let rejectProfile
  profileRequest.mockReturnValueOnce(
    new Promise((_, reject) => {
      rejectProfile = reject
    }),
  )
  profileRequest.mockRejectedValue(new Error("Network error"))
  const store = configureStore({
    reducer: { [authApi.reducerPath]: authApi.reducer },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(authApi.middleware),
  })
  render(
    createElement(
      Provider,
      { store },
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
  rejectProfile(new Error("Network error"))
  const retry = await screen.findByRole("button", { name: "Prøv igjen" })
  await userEvent.setup().click(retry)
  await waitFor(() => expect(profileRequest).toHaveBeenCalledTimes(2))
})
