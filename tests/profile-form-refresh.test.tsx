import { readFile } from "node:fs/promises"

import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"

const { updateProfile } = vi.hoisted(() => ({ updateProfile: vi.fn() }))

vi.mock("../src/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/api/client")>()
  return { ...actual, updateProfile }
})

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"

const catalog = JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown
installMessages("nb", catalog)
setLanguage("nb")
const { ProfileForm } = await import("../src/features/profile/ProfileForm")

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

it("reports that the profile was saved when refreshing the account fails", async () => {
  updateProfile.mockResolvedValue({})
  let finishRefresh: (() => void) | undefined
  const pendingRefresh = new Promise<void>((resolve) => {
    finishRefresh = resolve
  })
  const onSaved = vi.fn().mockRejectedValueOnce(new Error("Session refresh failed")).mockReturnValueOnce(pendingRefresh)
  const user = userEvent.setup()
  render(
    <ProfileForm
      profile={{
        first_name: "Ola",
        middle_name: null,
        last_name: "Nordmann",
        address: "Testveien 1",
        zip: "0123",
        city: "Oslo",
        phone: "+47 999 99 999",
        email: "ola@example.test",
        judge_qualifications: [],
      }}
      onSaved={onSaved}
    />,
  )

  await user.clear(screen.getByRole("textbox", { name: /Fornavn/ }))
  await user.type(screen.getByRole("textbox", { name: /Fornavn/ }), "Olaa")
  await user.click(screen.getByRole("button", { name: "Lagre profil" }))

  expect((await screen.findByRole("alert")).textContent).toBe(
    "Profilen ble lagret, men kontoinformasjonen kunne ikke oppdateres. Last siden på nytt for å se endringene.",
  )
  expect(screen.queryByText("Kunne ikke lagre profilen. Prøv igjen.")).toBeNull()
  expect((screen.getByRole("button", { name: "Lagre profil" }) as HTMLButtonElement).disabled).toBe(true)
  expect(updateProfile).toHaveBeenCalledOnce()
  expect(onSaved).toHaveBeenCalledOnce()

  await user.click(screen.getByRole("button", { name: "Prøv igjen" }))

  const status = await screen.findByRole("status")
  expect(status.textContent).toContain("Oppdaterer kontoinformasjonen")
  expect(status.querySelector(".animate-spin")).toBeTruthy()
  expect((screen.getByRole("button", { name: "Prøv igjen" }) as HTMLButtonElement).disabled).toBe(true)
  finishRefresh?.()

  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull())
  expect(screen.getByText("Profilen er lagret.")).toBeTruthy()
  expect(updateProfile).toHaveBeenCalledOnce()
  expect(onSaved).toHaveBeenCalledTimes(2)
})
