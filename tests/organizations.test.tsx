import { readFile } from "node:fs/promises"

import { cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"

import type { OrganizationRecord } from "../src/api/client"

const { createOrganization, listOrganizations } = vi.hoisted(() => ({
  createOrganization: vi.fn(),
  listOrganizations: vi.fn(),
}))

vi.mock("../src/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/api/client")>()
  return { ...actual, createOrganization, listOrganizations }
})

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"

const catalog = JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown
installMessages("nb", catalog)
setLanguage("nb")
const { Organizations } = await import("../src/features/admin/Organizations")

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

it("keeps the save confirmation and shows a load error when refreshing organizations fails", async () => {
  listOrganizations.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("Temporary failure"))
  createOrganization.mockResolvedValue({})
  const user = userEvent.setup()
  render(<Organizations />)

  await waitFor(() => expect(listOrganizations).toHaveBeenCalledTimes(1))
  await user.type(screen.getByLabelText(/organisasjonsnavn/i), "Bryggelaget")
  await user.type(screen.getByLabelText(/organisasjonsnummer/i), "123456789")
  await user.click(screen.getByRole("button", { name: "Opprett organisasjon" }))

  expect(await screen.findByText("Organisasjonen er opprettet.")).toBeTruthy()
  expect((await screen.findByRole("alert")).textContent).toContain("Kunne ikke laste organisasjonene.")
  expect(screen.queryByText("Kunne ikke lagre organisasjonen.")).toBeNull()
  expect(listOrganizations).toHaveBeenCalledTimes(2)
  expect(createOrganization).toHaveBeenCalledWith("Bryggelaget", "123456789", null)
})

it("keeps organization form values when creation fails", async () => {
  listOrganizations.mockResolvedValue([])
  createOrganization.mockRejectedValue(new Error("Temporary failure"))
  const user = userEvent.setup()
  render(<Organizations />)
  const name = screen.getByLabelText(/organisasjonsnavn/i) as HTMLInputElement
  const organizationNumber = screen.getByLabelText(/organisasjonsnummer/i) as HTMLInputElement
  await user.type(name, "Bryggelaget")
  await user.type(organizationNumber, "123456789")
  await user.click(screen.getByRole("button", { name: "Opprett organisasjon" }))

  expect((await screen.findByRole("alert")).textContent).toContain("Kunne ikke lagre organisasjonen.")
  expect(name.value).toBe("Bryggelaget")
  expect(organizationNumber.value).toBe("123456789")
  expect(listOrganizations).toHaveBeenCalledTimes(1)
})

it("syncs organization fields with updated server values after reloading the list", async () => {
  const initialOrganization: OrganizationRecord = {
    id: "org-1",
    name: "Gammelt navn",
    organizationNumber: "123456789",
    logoDataUrl: null,
    locked: false,
  }
  const refreshedOrganization: OrganizationRecord = {
    ...initialOrganization,
    name: "Oppdatert navn fra server",
    organizationNumber: "987654321",
  }
  listOrganizations.mockResolvedValueOnce([initialOrganization]).mockResolvedValueOnce([refreshedOrganization])
  createOrganization.mockResolvedValue({})
  const user = userEvent.setup()
  render(<Organizations />)

  const row = await screen.findByRole("listitem")
  const rowFields = within(row)
  const rowName = rowFields.getByLabelText(/organisasjonsnavn/i) as HTMLInputElement
  const rowNumber = rowFields.getByLabelText(/organisasjonsnummer/i) as HTMLInputElement
  await user.clear(rowName)
  await user.type(rowName, "Lokal endring")

  const organizationNameFields = screen.getAllByLabelText(/organisasjonsnavn/i)
  const organizationNumberFields = screen.getAllByLabelText(/organisasjonsnummer/i)
  await user.type(organizationNameFields[0], "Ny organisasjon")
  await user.type(organizationNumberFields[0], "222222222")
  await user.click(screen.getByRole("button", { name: "Opprett organisasjon" }))

  await waitFor(() => expect(listOrganizations).toHaveBeenCalledTimes(2))
  expect(await rowFields.findByDisplayValue("Oppdatert navn fra server")).toBeTruthy()
  expect(rowNumber.value).toBe("987654321")
})

it("keeps the organization list visible and marks it busy during a delayed refresh", async () => {
  const initialOrganization: OrganizationRecord = {
    id: "org-1",
    name: "Bryggelaget",
    organizationNumber: "123456789",
    logoDataUrl: null,
    locked: false,
  }
  const updatedOrganization = { ...initialOrganization, name: "Oppdatert bryggelag" }
  let finishRefresh: (organizations: OrganizationRecord[]) => void = () => {}
  listOrganizations
    .mockResolvedValueOnce([initialOrganization])
    .mockReturnValueOnce(
      new Promise((resolve) => {
        finishRefresh = resolve
      }),
    )
  createOrganization.mockResolvedValue({})
  const user = userEvent.setup()
  render(<Organizations />)

  await screen.findByDisplayValue("Bryggelaget")
  await user.type(screen.getAllByLabelText(/^organisasjonsnavn$/i)[0], "Ny organisasjon")
  await user.type(screen.getAllByLabelText(/organisasjonsnummer/i)[0], "987654321")
  await user.click(screen.getByRole("button", { name: "Opprett organisasjon" }))

  await waitFor(() => expect(listOrganizations).toHaveBeenCalledTimes(2))
  expect(screen.getByDisplayValue("Bryggelaget")).toBeTruthy()
  expect(screen.getByRole("list").getAttribute("aria-busy")).toBe("true")
  expect(screen.getByRole("status").textContent).toContain("Laster organisasjoner")

  finishRefresh([updatedOrganization])
  expect(await screen.findByDisplayValue("Oppdatert bryggelag")).toBeTruthy()
  expect(screen.getByRole("list").getAttribute("aria-busy")).toBe("false")
})

it("ignores an older organization list response that arrives after the post-save refresh", async () => {
  const staleOrganizations: OrganizationRecord[] = [
    { id: "org-old", name: "Gammelt svar", organizationNumber: "111111111", logoDataUrl: null, locked: false },
  ]
  const refreshedOrganizations: OrganizationRecord[] = [
    { id: "org-new", name: "Oppdatert liste", organizationNumber: "222222222", logoDataUrl: null, locked: false },
  ]
  let finishInitial: (organizations: OrganizationRecord[]) => void = () => {}
  let finishRefresh: (organizations: OrganizationRecord[]) => void = () => {}
  listOrganizations
    .mockReturnValueOnce(
      new Promise((resolve) => {
        finishInitial = resolve
      }),
    )
    .mockReturnValueOnce(
      new Promise((resolve) => {
        finishRefresh = resolve
      }),
    )
  createOrganization.mockResolvedValue({})
  const user = userEvent.setup()
  render(<Organizations />)

  await waitFor(() => expect(listOrganizations).toHaveBeenCalledTimes(1))
  await user.type(screen.getByLabelText(/organisasjonsnavn/i), "Ny organisasjon")
  await user.type(screen.getByLabelText(/organisasjonsnummer/i), "333333333")
  await user.click(screen.getByRole("button", { name: "Opprett organisasjon" }))
  await waitFor(() => expect(listOrganizations).toHaveBeenCalledTimes(2))

  finishRefresh(refreshedOrganizations)
  expect(await screen.findByDisplayValue("Oppdatert liste")).toBeTruthy()
  finishInitial(staleOrganizations)
  await waitFor(() => expect(screen.queryByDisplayValue("Gammelt svar")).toBeNull())
  expect(screen.getByDisplayValue("Oppdatert liste")).toBeTruthy()
})

it("retries a failed organization save and clears the form after success", async () => {
  listOrganizations.mockResolvedValue([])
  let finishRetry: (() => void) | undefined
  const pendingRetry = new Promise<void>((resolve) => {
    finishRetry = resolve
  })
  createOrganization.mockRejectedValueOnce(new Error("Temporary failure")).mockReturnValueOnce(pendingRetry)
  const user = userEvent.setup()
  render(<Organizations />)
  const name = screen.getByLabelText(/organisasjonsnavn/i) as HTMLInputElement
  const organizationNumber = screen.getByLabelText(/organisasjonsnummer/i) as HTMLInputElement
  await user.type(name, "Bryggelaget")
  await user.type(organizationNumber, "123456789")
  await user.click(screen.getByRole("button", { name: "Opprett organisasjon" }))

  expect((await screen.findByRole("alert")).textContent).toContain("Kunne ikke lagre organisasjonen.")
  const retry = screen.getByRole("button", { name: "Prøv igjen" })
  await user.dblClick(retry)

  expect((retry as HTMLButtonElement).disabled).toBe(true)
  const status = await screen.findByRole("status")
  expect(status.textContent).toContain("Lagrer organisasjonen")
  expect(status.querySelector(".animate-spin")).toBeTruthy()
  expect(createOrganization).toHaveBeenCalledTimes(2)
  finishRetry?.()
  expect(await screen.findByText("Organisasjonen er opprettet.")).toBeTruthy()
  expect(createOrganization).toHaveBeenLastCalledWith("Bryggelaget", "123456789", null)
  expect(name.value).toBe("")
  expect(organizationNumber.value).toBe("")
})

it("retries loading organizations after the initial request fails", async () => {
  const organizations: OrganizationRecord[] = [
    {
      id: "org-1",
      name: "Bryggelaget",
      organizationNumber: "123456789",
      logoDataUrl: null,
      locked: false,
    },
  ]
  let finishRetry: (organizations: OrganizationRecord[]) => void = () => {}
  const pendingRetry = new Promise<OrganizationRecord[]>((resolve) => {
    finishRetry = resolve
  })
  listOrganizations.mockRejectedValueOnce(new Error("Temporary failure")).mockReturnValueOnce(pendingRetry)
  const user = userEvent.setup()
  render(<Organizations />)

  await user.click(await screen.findByRole("button", { name: "Prøv igjen" }))
  expect(await screen.findByText("Laster organisasjoner …")).toBeTruthy()
  finishRetry(organizations)

  expect(await screen.findByDisplayValue("Bryggelaget")).toBeTruthy()
  expect(listOrganizations).toHaveBeenCalledTimes(2)
})
