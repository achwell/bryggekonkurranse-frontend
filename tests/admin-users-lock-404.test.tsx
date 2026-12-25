import { readFile } from "node:fs/promises"

import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { MemoryRouter } from "react-router"

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"

const catalog = JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown
installMessages("nb", catalog)
setLanguage("nb")

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it.each([
  { locked: false, button: "Lås ola@example.test" },
  { locked: true, button: "Lås opp ola@example.test" },
])("refreshes the user list when $button returns 404", async ({ locked, button }) => {
  const user = userEvent.setup()
  let listRequests = 0
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)
    if (url.pathname === "/api/v1/auth/csrf") {
      return Response.json({ headerName: "X-CSRF-TOKEN", token: "test-token" })
    }
    if (request.method === "GET" && url.pathname === "/api/v1/admin/users/page") {
      listRequests++
      return Response.json({
        items: [
          {
            id: "user-1",
            displayName: "Ola Nordmann",
            roles: ["BREWER"],
            organizations: [],
            profile: {
              first_name: "Ola",
              last_name: "Nordmann",
              email: "ola@example.test",
              address: "Testveien 1",
              zip: "0123",
              city: "Oslo",
              phone: "+47 999 99 999",
            },
            locked,
          },
        ],
        page: 0,
        size: 10,
        totalItems: 1,
        totalPages: 1,
      })
    }
    if (request.method === "PUT" && url.pathname === "/api/v1/admin/users/user-1/lock") {
      return Response.json({ message: "User not found" }, { status: 404 })
    }
    throw new Error(`Unexpected request: ${request.method} ${url.pathname}`)
  })
  vi.stubGlobal("fetch", fetchMock)
  const { AdminUsers } = await import("../src/features/admin/AdminUsers")

  render(
    <MemoryRouter>
      <AdminUsers currentUserId="admin" isMaster refreshSession={async () => {}} />
    </MemoryRouter>,
  )

  await user.click(await screen.findByRole("button", { name: button }))

  expect(await screen.findByText("Brukeren finnes ikke lenger.")).toBeTruthy()
  await waitFor(() => expect(listRequests).toBe(2))
  expect(screen.queryByText("Kunne ikke oppdatere brukerens låsestatus.")).toBeNull()
})

it.each([
  { locked: false, button: "Lås ola@example.test" },
  { locked: true, button: "Lås opp ola@example.test" },
])("shows a clear error when $button fails on the server", async ({ locked, button }) => {
  const user = userEvent.setup()
  vi.stubGlobal(
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = input instanceof Request ? input : new Request(input, init)
      const url = new URL(request.url)
      if (url.pathname === "/api/v1/auth/csrf") {
        return Response.json({ headerName: "X-CSRF-TOKEN", token: "test-token" })
      }
      if (request.method === "GET" && url.pathname === "/api/v1/admin/users/page") {
        return Response.json({
          items: [
            {
              id: "user-1",
              displayName: "Ola Nordmann",
              roles: ["BREWER"],
              organizations: [],
              profile: {
                first_name: "Ola",
                last_name: "Nordmann",
                email: "ola@example.test",
                address: "Testveien 1",
                zip: "0123",
                city: "Oslo",
                phone: "+47 999 99 999",
              },
              locked,
            },
          ],
          page: 0,
          size: 10,
          totalItems: 1,
          totalPages: 1,
        })
      }
      if (request.method === "PUT" && url.pathname === "/api/v1/admin/users/user-1/lock") {
        return Response.json({ message: "Unexpected server failure" }, { status: 500 })
      }
      throw new Error(`Unexpected request: ${request.method} ${url.pathname}`)
    },
  )
  const { AdminUsers } = await import("../src/features/admin/AdminUsers")

  render(
    <MemoryRouter>
      <AdminUsers currentUserId="admin" isMaster refreshSession={async () => {}} />
    </MemoryRouter>,
  )

  await user.click(await screen.findByRole("button", { name: button }))

  expect((await screen.findByRole("alert")).textContent).toBe("Kunne ikke endre kontolåsen. Prøv igjen.")
  expect(screen.queryByText("Brukeren er låst.")).toBeNull()
  expect(screen.queryByText("Brukeren er låst opp.")).toBeNull()
})

it.each([
  { judgeActive: true, button: "Deaktiver dommer" },
  { judgeActive: false, button: "Aktiver dommer" },
])("shows a clear error when $button fails on the server", async ({ judgeActive, button }) => {
  const user = userEvent.setup()
  vi.stubGlobal(
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = input instanceof Request ? input : new Request(input, init)
      const url = new URL(request.url)
      if (url.pathname === "/api/v1/auth/csrf") {
        return Response.json({ headerName: "X-CSRF-TOKEN", token: "test-token" })
      }
      if (request.method === "GET" && url.pathname === "/api/v1/admin/users/page") {
        return Response.json({
          items: [
            {
              id: "user-1",
              displayName: "Ola Nordmann",
              roles: [],
              organizations: [{ id: "org-1", roles: ["JUDGE"] }],
              judgeQualifications: ["NORBRYGG"],
              judgeActive,
              profile: {
                first_name: "Ola",
                last_name: "Nordmann",
                email: "ola@example.test",
                address: "Testveien 1",
                zip: "0123",
                city: "Oslo",
                phone: "+47 999 99 999",
              },
            },
          ],
          page: 0,
          size: 10,
          totalItems: 1,
          totalPages: 1,
        })
      }
      if (request.method === "PUT" && url.pathname === "/api/v1/admin/users/user-1/judge-active") {
        return Response.json({ message: "Unexpected server failure" }, { status: 500 })
      }
      throw new Error(`Unexpected request: ${request.method} ${url.pathname}`)
    },
  )
  const { AdminUsers } = await import("../src/features/admin/AdminUsers")

  render(
    <MemoryRouter>
      <AdminUsers currentUserId="admin" refreshSession={async () => {}} />
    </MemoryRouter>,
  )

  await user.click(await screen.findByRole("button", { name: new RegExp(button) }))

  expect((await screen.findByRole("alert")).textContent).toBe("Kunne ikke endre dommerstatusen. Prøv igjen.")
  expect(screen.queryByText("Dommerstatusen er aktivert.")).toBeNull()
  expect(screen.queryByText("Dommerstatusen er deaktivert.")).toBeNull()
})

it("sends one user search request after rapid typing", async () => {
  const searches: string[] = []
  vi.stubGlobal(
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = input instanceof Request ? input : new Request(input, init)
      const url = new URL(request.url)
      if (url.pathname !== "/api/v1/admin/users/page") {
        throw new Error(`Unexpected request: ${request.method} ${url.pathname}`)
      }
      searches.push(url.searchParams.get("search") ?? "")
      return Response.json({ items: [], page: 0, size: 10, totalItems: 0, totalPages: 0 })
    },
  )
  const user = userEvent.setup({ delay: 10 })
  const { AdminUsers } = await import("../src/features/admin/AdminUsers")

  render(
    <MemoryRouter>
      <AdminUsers currentUserId="admin" refreshSession={async () => {}} />
    </MemoryRouter>,
  )

  await waitFor(() => expect(searches).toEqual([""]))
  await user.type(await screen.findByRole("searchbox"), "porter")

  await waitFor(() => expect(searches).toEqual(["", "porter"]))
})
