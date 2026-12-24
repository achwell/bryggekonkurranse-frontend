import { readFile } from "node:fs/promises"

import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"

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
