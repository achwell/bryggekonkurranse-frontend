// @vitest-environment node

import assert from "node:assert/strict"

import { Window } from "happy-dom"
import { createElement } from "react"
import { createServer } from "vite"
import { onTestFinished, test, vi } from "vitest"

import { readCatalog } from "../scripts/message-catalogs.mjs"
import type { RegistrationWritable } from "../src/api/generated/types.gen"

test("registration requires matching email and password and preserves a four-digit postcode", async () => {
  const dom = new Window({ url: "http://localhost" })
  Object.defineProperty(globalThis, "window", { value: dom, configurable: true })
  Object.defineProperty(globalThis, "document", { value: dom.document, configurable: true, writable: true })
  globalThis.localStorage = dom.localStorage
  Object.defineProperty(globalThis, "navigator", { value: dom.navigator, configurable: true })
  Object.defineProperty(globalThis, "HTMLElement", { value: dom.HTMLElement, configurable: true, writable: true })
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const { render, cleanup, waitFor } = await import("@testing-library/react")
  const { default: userEvent } = await import("@testing-library/user-event")
  onTestFinished(async () => {
    cleanup()
    await dom.happyDOM.close()
  })

  const requests: RegistrationWritable[] = []
  vi.stubGlobal("fetch", async (request: Request) => {
    const path = new URL(request.url).pathname
    if (path === "/api/v1/auth/csrf") {
      return Response.json({ headerName: "X-CSRF-TOKEN", token: "test-token" })
    }
    assert.equal(path, "/api/v1/auth/register")
    assert.equal(request.method, "POST")
    requests.push(await request.json())
    return new Response(null, { status: 204 })
  })

  onTestFinished(() => {
    vi.unstubAllGlobals()
  })
  const server = await createServer({
    server: { middlewareMode: true, preTransformRequests: false, ws: false },
    appType: "custom",
  })
  onTestFinished(() => server.close())
  const { installMessages } = await server.ssrLoadModule("/src/i18n/messages.ts")
  const nb = await readCatalog("nb")
  installMessages("nb", nb)
  const { setLanguage } = await server.ssrLoadModule("/src/i18n/language.ts")
  setLanguage("nb")
  const { RegistrationForm } = await server.ssrLoadModule("/src/features/auth/RegistrationForm.tsx")

  const onRegistered = vi.fn()
  const view = render(createElement(RegistrationForm, { onRegistered, onCancel: () => {} }))
  const user = userEvent.setup()
  const field = (label: string) => view.getByLabelText(new RegExp(`^${label}(?: \\*)?$`))
  const submit = () => user.click(view.getByRole("button", { name: "Opprett konto" }))
  const replace = async (label: string, value: string) => {
    const input = field(label)
    await user.clear(input)
    await user.type(input, value)
  }

  const email = "ola@example.test"
  const password = "test-password"
  for (const [label, value] of [
    ["Fornavn", "Ola"],
    ["Etternavn", "Nordmann"],
    ["Adresse", "Gate 1"],
    ["Postnummer", "0001"],
    ["Poststed", "Oslo"],
    ["Telefonnummer", "+47 999 99 999"],
    ["E-postadresse", email],
    ["Gjenta e-post", "wrong@example.test"],
    ["Passord", password],
    ["Gjenta passord", password],
  ]) {
    await user.type(field(label), value)
  }

  const assertBlocked = async (message: string) => {
    await submit()
    await view.findByText(message)
    assert.equal(requests.length, 0)
    assert.equal(onRegistered.mock.calls.length, 0)
  }

  await assertBlocked(nb.common.emailAddressesDoNotMatch)
  await replace("Gjenta e-post", email)
  await replace("Gjenta passord", "wrong-password")
  await assertBlocked(nb.common.passwordsDoNotMatch)
  await replace("Gjenta passord", password)

  for (const invalid of ["001", "00001", "00a1"]) {
    await replace("Postnummer", invalid)
    await assertBlocked(nb.profile.postalCodeFourDigits)
  }

  await replace("Postnummer", "0001")
  await user.click(view.getByRole("checkbox", { name: nb.common.registerAsJudge }))
  await submit()
  const qualificationError = await view.findByRole("alert")
  assert.equal(qualificationError.textContent, nb.profile.selectAtLeastOneQualification)
  assert.equal(requests.length, 0)
  await user.click(view.getByDisplayValue("BJCP"))
  await submit()
  await waitFor(() => assert.equal(onRegistered.mock.calls.length, 1))
  assert.equal(requests.length, 1)
  const [request] = requests
  assert.deepEqual(Object.keys(request).sort(), ["password", "profile"])
  assert.equal(request.password, password)
  assert.equal(request.profile.email, email)
  assert.equal(request.profile.zip, "0001")
  assert.deepEqual(request.profile.judge_qualifications, ["BJCP"])
})
