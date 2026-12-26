import { readFile } from "node:fs/promises"

import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"

const { setOrganizationMembership, updateUser } = vi.hoisted(() => ({
  setOrganizationMembership: vi.fn(),
  updateUser: vi.fn(),
}))

vi.mock("../src/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/api/client")>()
  return { ...actual, setOrganizationMembership, updateUser }
})

import { ApiRequestError } from "../src/api/client"
import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"

const catalog = JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown
installMessages("nb", catalog)
setLanguage("nb")
const { UserEditor } = await import("../src/features/admin/UserEditor")

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

it("retries a 409 membership update without resending the profile", async () => {
  updateUser.mockResolvedValue({})
  let finishMembership: (() => void) | undefined
  const pendingMembership = new Promise<void>((resolve) => {
    finishMembership = resolve
  })
  setOrganizationMembership
    .mockRejectedValueOnce(new ApiRequestError(409, "Conflict"))
    .mockReturnValueOnce(pendingMembership)
  const user = userEvent.setup()
  const saved = vi.fn()
  render(
    <UserEditor
      user={{
        id: "user-1",
        displayName: "Ola Nordmann",
        profile: {
          first_name: "Ola",
          middle_name: null,
          last_name: "Nordmann",
          address: "Gate 1",
          zip: "0123",
          city: "Oslo",
          phone: "+4799999999",
          email: "ola@example.test",
          brewery_name: null,
          judge_qualifications: [],
        },
        roles: ["BREWER"],
        organizations: [{ id: "org-1", name: "Bryggelaget", organizationNumber: "123456789", roles: ["ORGANIZER"] }],
        judgeQualifications: ["NOT_CERTIFIED"],
        judgeActive: true,
        locked: false,
      }}
      organizationId="org-1"
      onSaved={saved}
      onCancel={() => {}}
      onAccessLost={() => {}}
    />,
  )

  await user.clear(screen.getByLabelText(/Fornavn/))
  await user.type(screen.getByLabelText(/Fornavn/), "Olaa")
  await user.click(screen.getByRole("button", { name: "Lagre endringer" }))

  expect(await screen.findByRole("alert")).toBeTruthy()
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Brukerprofilen er oppdatert, men organisasjonstilhørigheten ble ikke lagret.",
  )
  expect(screen.queryByText(/E-postadressen er allerede i bruk/)).toBeNull()
  expect(screen.getByLabelText(/E-postadresse/).getAttribute("aria-invalid")).not.toBe("true")
  expect(updateUser).toHaveBeenCalledOnce()
  expect(setOrganizationMembership).toHaveBeenCalledOnce()

  await user.click(screen.getByRole("button", { name: "Prøv igjen" }))

  const status = await screen.findByRole("status")
  expect(status.textContent).toContain("Oppdaterer organisasjonstilhørigheten")
  expect(status.querySelector(".animate-spin")).toBeTruthy()
  expect((screen.getByRole("button", { name: "Prøv igjen" }) as HTMLButtonElement).disabled).toBe(true)
  finishMembership?.()

  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull())
  expect(saved).toHaveBeenCalledWith("Brukeren er oppdatert.")
  expect(updateUser).toHaveBeenCalledOnce()
  expect(setOrganizationMembership).toHaveBeenCalledTimes(2)
  expect(saved).toHaveBeenCalledOnce()
})
