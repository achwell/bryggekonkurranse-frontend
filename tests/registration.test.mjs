import assert from 'node:assert/strict';
import { test } from 'node:test';

import { JSDOM } from 'jsdom';
import { createElement } from 'react';
import { createServer } from 'vite';

import { readCatalog } from '../scripts/message-catalogs.mjs';

test("registration requires matching email and password and preserves a four-digit postcode", async (context) => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" })
  globalThis.window = dom.window
  globalThis.document = dom.window.document
  globalThis.localStorage = dom.window.localStorage
  Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true })
  globalThis.HTMLElement = dom.window.HTMLElement
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  context.after(() => dom.window.close())

  const { render, cleanup, waitFor } = await import("@testing-library/react")
  const { default: userEvent } = await import("@testing-library/user-event")
  context.after(cleanup)

  const requests = []
  context.mock.method(globalThis, "fetch", async (request) => {
    const path = new URL(request.url).pathname
    if (path === "/api/v1/auth/csrf") {
      return Response.json({ headerName: "X-CSRF-TOKEN", token: "test-token" })
    }
    assert.equal(path, "/api/v1/auth/register")
    assert.equal(request.method, "POST")
    requests.push(await request.json())
    return new Response(null, { status: 204 })
  })

  const server = await createServer({
    server: { middlewareMode: true, preTransformRequests: false, ws: false },
    appType: "custom",
  })
  context.after(() => server.close())
  const { installMessages } = await server.ssrLoadModule("/src/i18n/messages.ts")
  const nb = await readCatalog("nb")
  installMessages("nb", nb)
  const { setLanguage } = await server.ssrLoadModule("/src/i18n/language.ts")
  setLanguage("nb")
  const { RegistrationForm } = await server.ssrLoadModule("/src/features/auth/RegistrationForm.tsx")

  const onRegistered = context.mock.fn()
  const view = render(createElement(RegistrationForm, { onRegistered, onCancel: () => {} }))
  const user = userEvent.setup()
  const field = (label) => view.getByLabelText(new RegExp(`^${label}(?: \\*)?$`))
  const submit = () => user.click(view.getByRole("button", { name: "Opprett konto" }))
  const replace = async (label, value) => {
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
      ['Telefonnummer', '+47 999 99 999'],
    ["E-postadresse", email],
    ["Gjenta e-post", "wrong@example.test"],
    ["Passord", password],
    ["Gjenta passord", password],
  ]) {
    await user.type(field(label), value)
  }

  const assertBlocked = async (message) => {
    await submit()
    await view.findByText(message)
    assert.equal(requests.length, 0)
    assert.equal(onRegistered.mock.callCount(), 0)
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
  await submit()
  await waitFor(() => assert.equal(onRegistered.mock.callCount(), 1))
  assert.equal(requests.length, 1)
  const [request] = requests
  assert.deepEqual(Object.keys(request).sort(), ["password", "profile"])
  assert.equal(request.password, password)
  assert.equal(request.profile.email, email)
  assert.equal(request.profile.zip, "0001")
})
