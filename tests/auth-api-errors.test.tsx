import { readFile } from "node:fs/promises"

import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router"
import { afterEach, describe, expect, it, vi } from "vitest"

const { login, register, registerOrganization } = vi.hoisted(() => ({
  login: vi.fn(),
  register: vi.fn(),
  registerOrganization: vi.fn(),
}))

vi.mock("../src/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/api/client")>()
  return {
    ...actual,
    login,
    register: register,
    createOrganizationWithAdminAccount: registerOrganization,
  }
})

import { ApiRequestError } from "../src/api/client"
import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"

const nb = JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown
installMessages("nb", nb)
setLanguage("nb")
const { SignIn } = await import("../src/features/auth/SignIn")
const { RegistrationForm } = await import("../src/features/auth/RegistrationForm")

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe("authentication API error messages", () => {
  it("shows the incorrect-email-or-password message after a 401 login response", async () => {
    login.mockRejectedValue(new ApiRequestError(401, "Unauthorized"))
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <SignIn checkingSession={false} refreshSession={async () => {}} />
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText(/E-postadresse/), "wrong@example.test")
    await user.type(screen.getByLabelText(/Passord/), "wrong-password")
    await user.click(screen.getByRole("button", { name: "Logg inn" }))

    expect((await screen.findByRole("alert")).textContent).toContain("Feil e-postadresse eller passord")
  })

  it("shows the email conflict on the email field for a 409 account registration", async () => {
    register.mockRejectedValue(new ApiRequestError(409, "Conflict"))
    const user = userEvent.setup()
    render(<RegistrationForm onRegistered={() => {}} onCancel={() => {}} />)
    await fillAccountForm(user)
    await user.click(screen.getByRole("button", { name: "Opprett konto" }))

    await waitFor(() => expect(screen.getByLabelText(/E-postadresse/).getAttribute("aria-invalid")).toBe("true"))
    expect(screen.getByText(/E-postadressen er allerede i bruk/)).toBeTruthy()
  })

  it("shows the organization conflict as a root error for a 409 organization registration", async () => {
    registerOrganization.mockRejectedValue(new ApiRequestError(409, "Conflict"))
    const user = userEvent.setup()
    render(<RegistrationForm onRegistered={() => {}} onCancel={() => {}} organizationRegistration />)
    await user.type(screen.getByLabelText(/Organisasjonsnavn/), "Bryggelaget")
    await user.type(screen.getByLabelText(/Organisasjonsnummer/), "123456789")
    await fillAccountForm(user)
    await user.click(screen.getByRole("button", { name: "Opprett konto" }))

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Organisasjonsnavnet eller organisasjonsnummeret er allerede i bruk",
    )
  })
})

const fillAccountForm = async (user: ReturnType<typeof userEvent.setup>) => {
  for (const [label, value] of [
    ["Fornavn", "Ola"],
    ["Etternavn", "Nordmann"],
    ["Adresse", "Gate 1"],
    ["Postnummer", "0001"],
    ["Poststed", "Oslo"],
    ["Telefonnummer", "+47 999 99 999"],
    ["E-postadresse", "ola@example.test"],
    ["Gjenta e-post", "ola@example.test"],
    ["Passord", "test-password"],
    ["Gjenta passord", "test-password"],
  ]) {
    await user.type(screen.getByLabelText(new RegExp(label)), value)
  }
}
