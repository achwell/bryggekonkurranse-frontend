import { readFile } from "node:fs/promises"

import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"

const { uploadPicture } = vi.hoisted(() => ({ uploadPicture: vi.fn() }))

vi.mock("../src/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/api/client")>()
  return { ...actual, uploadPicture }
})

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"

const catalog = JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown
installMessages("nb", catalog)
setLanguage("nb")
const { ProfilePictureSettings } = await import("../src/features/account/ProfilePictureSettings")

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

it("shows upload success when refreshing the profile after upload fails", async () => {
  uploadPicture.mockResolvedValue({})
  let finishRefresh: (() => void) | undefined
  const pendingRefresh = new Promise<void>((resolve) => {
    finishRefresh = resolve
  })
  const onSaved = vi.fn().mockRejectedValueOnce(new Error("Refresh failed")).mockReturnValueOnce(pendingRefresh)
  const user = userEvent.setup()
  render(<ProfilePictureSettings source="NONE" customAvailable={false} disabled={false} onSaved={onSaved} />)
  const file = new File(["image"], "logo.png", { type: "image/png" })

  await user.upload(screen.getByLabelText(/last opp eget bilde/i), file)
  await user.click(screen.getByRole("button", { name: "Last opp og vis bildet" }))

  expect((await screen.findByText("Profilbildet er oppdatert.")).textContent).toBe("Profilbildet er oppdatert.")
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Profilbildet er oppdatert, men kontovisningen kunne ikke oppdateres.",
  )
  expect(screen.queryByText("Kunne ikke lagre profilbildet. Prøv igjen.")).toBeNull()
  expect(uploadPicture).toHaveBeenCalledOnce()
  expect(onSaved).toHaveBeenCalledOnce()

  await user.click(screen.getByRole("button", { name: "Prøv igjen" }))

  const status = (await screen.findByText(/Oppdaterer kontoinformasjonen/)).closest('[role="status"]')
  if (!status) throw new Error("Expected a status while refreshing the account")
  expect(status.textContent).toContain("Oppdaterer kontoinformasjonen")
  expect(status.querySelector(".animate-spin")).toBeTruthy()
  expect((screen.getByRole("button", { name: "Prøv igjen" }) as HTMLButtonElement).disabled).toBe(true)
  finishRefresh?.()

  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull())
  expect(uploadPicture).toHaveBeenCalledOnce()
  expect(onSaved).toHaveBeenCalledTimes(2)
})
