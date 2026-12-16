import assert from "node:assert/strict"
import { after, afterEach, before, test } from "node:test"

import { JSDOM } from "jsdom"
import { createElement } from "react"
import { MemoryRouter, useLocation } from "react-router"
import { createServer } from "vite"

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" })
globalThis.window = dom.window
globalThis.document = dom.window.document
globalThis.localStorage = dom.window.localStorage
Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true })
globalThis.IS_REACT_ACT_ENVIRONMENT = true
let server, MobileBottomNav, render, cleanup, userEvent
before(async () => {
  ;({ render, cleanup } = await import("@testing-library/react"))
  ;({ default: userEvent } = await import("@testing-library/user-event"))
  server = await createServer({
    server: { middlewareMode: true, preTransformRequests: false, ws: false },
    appType: "custom",
  })
  const { installMessages } = await server.ssrLoadModule("/src/i18n/messages.ts")
  const { readCatalog } = await import("../scripts/message-catalogs.mjs")
  for (const lang of ["en", "nb"]) installMessages(lang, await readCatalog(lang))
  ;({ MobileBottomNav } = await server.ssrLoadModule("/src/app/MobileBottomNav.tsx"))
})
afterEach(() => cleanup())
after(async () => {
  await server?.close()
  dom.window.close()
})
const Location = () => {
  const loc = useLocation()
  return createElement("output", { "data-testid": "location" }, loc.pathname + loc.search + loc.hash)
}
const profile = { id: "u1", roles: ["MASTER", "BREWER"], organizations: [{ id: "o1", roles: ["JUDGE"] }] }
for (const count of [1, 3])
  test(`bottom nav links work with ${count} competition${count === 1 ? "" : "s"}`, async () => {
    const view = render(
      createElement(
        MemoryRouter,
        { initialEntries: ["/min-konto"] },
        createElement(
          "div",
          null,
          createElement(MobileBottomNav, {
            profile,
            pathname: "/min-konto",
            search: "",
            hash: "",
            competitionCount: count,
          }),
          createElement(Location),
        ),
      ),
    )
    const nav = view.container.querySelector(".mobile__bottom-nav")
    assert.ok(nav)
    const links = [...nav.querySelectorAll("a")]
    const expected = [
      "/konkurranser",
      ...(count > 1 ? ["/konkurranser#all-competitions"] : []),
      "/konkurranser?mobil=dommer",
      "/konkurranser?mobil=brygger",
      "/min-konto",
    ]
    assert.deepEqual(
      links.map((link) => link.getAttribute("href")),
      expected,
    )
    const user = userEvent.setup()
    for (let i = 0; i < links.length; i++) {
      await user.click(links[i])
      assert.equal(view.getByTestId("location").textContent, expected[i])
    }
  })
