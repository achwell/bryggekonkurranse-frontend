// @vitest-environment node

import assert from "node:assert/strict"

import { Window } from "happy-dom"
import { createElement } from "react"
import { MemoryRouter, useLocation } from "react-router"
import { afterAll, afterEach, beforeAll, test } from "vitest"

import type { Profile } from "../src/api/generated/types.gen"

const dom = new Window({ url: "http://localhost" })
Object.defineProperty(globalThis, "window", { value: dom, configurable: true })
Object.defineProperty(globalThis, "document", { value: dom.document, configurable: true, writable: true })
globalThis.localStorage = dom.localStorage
Object.defineProperty(globalThis, "navigator", { value: dom.navigator, configurable: true })
globalThis.IS_REACT_ACT_ENVIRONMENT = true
let MobileBottomNav: typeof import("../src/app/MobileBottomNav").MobileBottomNav
let render: typeof import("@testing-library/react").render
let cleanup: typeof import("@testing-library/react").cleanup
let userEvent: typeof import("@testing-library/user-event").default
beforeAll(async () => {
  ;({ render, cleanup } = await import("@testing-library/react"))
  ;({ default: userEvent } = await import("@testing-library/user-event"))
  const { installMessages } = await import("../src/i18n/messages.ts")
  const { readCatalog } = await import("../scripts/message-catalogs.mjs")
  for (const lang of ["en", "nb"] as const) installMessages(lang, await readCatalog(lang))
  ;({ MobileBottomNav } = await import("../src/app/MobileBottomNav.tsx"))
})
afterEach(() => cleanup())
afterAll(async () => {
  await dom.happyDOM.close()
})
const Location = () => {
  const loc = useLocation()
  return createElement("output", { "data-testid": "location" }, loc.pathname + loc.search + loc.hash)
}
const profile: Profile = {
  id: "u1",
  name: "User",
  roles: ["MASTER", "BREWER"],
  organizations: [{ id: "o1", name: "Organization", organizationNumber: "123456789", roles: ["JUDGE"] }],
  profileComplete: false,
  profile: {
    first_name: null,
    last_name: null,
    address: null,
    zip: null,
    city: null,
    phone: null,
    email: null,
    judge_qualifications: [],
  },
  pictureSource: "NONE",
  customPictureAvailable: false,
  judgeQualifications: [],
}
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
