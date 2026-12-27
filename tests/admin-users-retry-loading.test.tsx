import { readFile } from "node:fs/promises"

import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router"
import { afterEach, expect, it, vi } from "vitest"

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"

const catalog = JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown
installMessages("nb", catalog)
setLanguage("nb")

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it("shows a loading indicator while retrying the user list", async () => {
  const user = userEvent.setup()
  let listRequests = 0
  let resolveRetry: ((response: Response) => void) | undefined
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)
    if (request.method === "GET" && url.pathname === "/api/v1/admin/users/page") {
      listRequests++
      if (listRequests === 1) {
        return Promise.resolve(Response.json({ message: "Unavailable" }, { status: 503 }))
      }
      return new Promise<Response>((resolve) => {
        resolveRetry = resolve
      })
    }
    throw new Error(`Unexpected request: ${request.method} ${url.pathname}`)
  })
  vi.stubGlobal("fetch", fetchMock)
  const { AdminUsers } = await import("../src/features/admin/AdminUsers")

  render(
    <MemoryRouter>
      <AdminUsers currentUserId="admin" refreshSession={async () => {}} />
    </MemoryRouter>,
  )

  await user.click(await screen.findByRole("button", { name: "Prøv igjen" }))

  const status = await screen.findByRole("status")
  expect(status.textContent).toContain("Laster brukere")
  expect(status.querySelector(".animate-spin")).toBeTruthy()
  expect(listRequests).toBe(2)

  resolveRetry?.(
    Response.json({
      items: [],
      page: 0,
      size: 10,
      totalItems: 0,
      totalPages: 0,
    }),
  )
  expect(await screen.findByRole("button", { name: "Opprett bruker" })).toBeTruthy()
})

it("shows loading while search results for the current filters are being fetched", async () => {
  const user = userEvent.setup()
  let resolveSearch: ((response: Response) => void) | undefined
  const searches: string[] = []
  const userRecord = (displayName: string, email: string) => ({
    id: displayName,
    displayName,
    roles: ["BREWER"],
    organizations: [],
    profile: {
      first_name: displayName,
      last_name: "Test",
      email,
      address: "Testveien 1",
      zip: "0123",
      city: "Oslo",
      phone: "+47 999 99 999",
    },
  })
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)
    if (request.method === "GET" && url.pathname === "/api/v1/admin/users/page") {
      const search = url.searchParams.get("search") ?? ""
      searches.push(search)
      if (search === "porter") {
        return new Promise<Response>((resolve) => {
          resolveSearch = resolve
        })
      }
      return Promise.resolve(
        Response.json({
          items: [userRecord("Ola Nordmann", "ola@example.test")],
          page: 0,
          size: 10,
          totalItems: 1,
          totalPages: 1,
        }),
      )
    }
    throw new Error(`Unexpected request: ${request.method} ${url.pathname}`)
  })
  vi.stubGlobal("fetch", fetchMock)
  const { AdminUsers } = await import("../src/features/admin/AdminUsers")

  render(
    <MemoryRouter>
      <AdminUsers currentUserId="admin" refreshSession={async () => {}} />
    </MemoryRouter>,
  )

  expect(await screen.findByText("Ola Nordmann")).toBeTruthy()
  await user.type(screen.getByRole("searchbox"), "porter")

  await waitFor(() => expect(searches).toEqual(["", "porter"]))
  expect(screen.getByText("Laster brukere …")).toBeTruthy()
  expect(screen.queryByRole("cell", { name: "Ola Nordmann" })).toBeNull()
  expect(screen.getByRole("table").getAttribute("aria-busy")).toBe("true")

  resolveSearch?.(
    Response.json({
      items: [userRecord("Porter Test", "porter@example.test")],
      page: 0,
      size: 10,
      totalItems: 1,
      totalPages: 1,
    }),
  )
  expect(await screen.findByText("Porter Test")).toBeTruthy()
  expect(screen.getByRole("table").getAttribute("aria-busy")).toBe("false")
  expect(screen.queryByRole("status")?.querySelector(".animate-spin")).toBeNull()
})
