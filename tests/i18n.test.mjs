import assert from "node:assert/strict"
import { readdir, readFile } from "node:fs/promises"
import { join } from "node:path"
import { after, before, test } from "node:test"

import { act } from "@testing-library/react"
import { JSDOM } from "jsdom"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { MemoryRouter, Outlet, Route, Routes } from "react-router"
import ts from "typescript"
import { createServer } from "vite"

import { readCatalog } from "../scripts/message-catalogs.mjs"

const storage = new Map()
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  },
})
globalThis.document = { documentElement: { lang: "" } }
globalThis.window = { location: { origin: "http://localhost" } }

let server
let t
let setLanguage
let en

before(async () => {
  server = await createServer({
    server: { middlewareMode: true, preTransformRequests: false, ws: false },
    appType: "custom",
  })
  ;({ t } = await server.ssrLoadModule("/src/i18n/messages.ts"))
  ;({ setLanguage } = await server.ssrLoadModule("/src/i18n/language.ts"))
  en = await readCatalog("en")
  const { installMessages } = await server.ssrLoadModule("/src/i18n/messages.ts")
  installMessages("en", en)
  installMessages("nb", await readCatalog("nb"))
})

after(async () => {
  await server?.close()
})

test("translations are loaded from the backend and invalid responses fail explicitly", async () => {
  const { installMessages, loadMessages } = await server.ssrLoadModule("/src/i18n/messages.ts")
  const originalFetch = globalThis.fetch
  try {
    let requested
    globalThis.fetch = async (url) => {
      requested = url
      return new Response(JSON.stringify({ ...en, common: { ...en.common, signIn: "Updated remotely" } }))
    }
    await loadMessages("en")
    setLanguage("en")
    assert.equal(requested, "/api/v1/messages/en")
    assert.equal(t("signIn"), "Updated remotely")
    globalThis.fetch = async () => new Response(null, { status: 503 })
    await assert.rejects(loadMessages("nb"), /503/)
    globalThis.fetch = async () => new Response(JSON.stringify({ group: { signIn: "Sign in" } }))
    await assert.rejects(loadMessages("en"), /Missing translation/)
    assert.equal(t("signIn"), "Updated remotely")
    assert.throws(() => installMessages("en", { one: en, two: { signIn: "duplicate" } }), /Duplicate translation/)
    assert.throws(
      () => installMessages("en", { ...en, common: { ...en.common, pageOf: "Page {page}" } }),
      /Invalid translation parameters/,
    )
  } finally {
    globalThis.fetch = originalFetch
    installMessages("en", en)
  }
})

test("demo sign-in shows the weekly reset notice in Norwegian and English", async () => {
  const { Component: HomeRoute } = await server.ssrLoadModule("/src/app/routes/HomeRoute.tsx")
  const { t: translate } = await server.ssrLoadModule("/src/i18n/messages.ts")
  const session = { profile: null, checkingSession: false, refreshSession: async () => {} }
  const SessionOutlet = () => createElement(Outlet, { context: session })

  for (const language of ["nb", "en"]) {
    setLanguage(language)
    const markup = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ["/"] },
        createElement(
          Routes,
          null,
          createElement(
            Route,
            { path: "/", element: createElement(SessionOutlet) },
            createElement(Route, { index: true, element: createElement(HomeRoute) }),
          ),
        ),
      ),
    )
    const notice = translate("demoDataResetNotice")
    assert.match(markup, /id="demo-login"/)
    assert.ok(markup.includes(notice))
  }
})

test("round editor proposes per-category advancement and leaves boundary ties for the organiser", async () => {
  const { RoundEditor } = await server.ssrLoadModule("/src/features/judging/RoundEditor.tsx")
  setLanguage("en")
  const sites = [
    { id: "site1", versionId: "v", categoryNumber: 1, name: "One", judgeIds: [] },
    { id: "site2", versionId: "v", categoryNumber: 2, name: "Two", judgeIds: [] },
  ]
  const rounds = [
    { id: "r1", siteId: "site1", stage: "PRELIMINARY", name: "One", closed: true, entryIds: ["a", "b", "c"] },
    { id: "r2", siteId: "site2", stage: "PRELIMINARY", name: "Two", closed: true, entryIds: ["d", "e"] },
  ]
  const entries = [
    ["a", 1, 50, "r1"],
    ["b", 1, 40, "r1"],
    ["c", 1, 40, "r1"],
    ["d", 2, 48, "r2"],
    ["e", 2, 47, "r2"],
  ].map(([id, categoryNumber, score, roundId]) => ({
    id,
    name: id,
    style: { versionId: "v", categoryNumber, categoryName: `Category ${categoryNumber}` },
    assignments: [{ round: { id: roundId }, ineligible: false, review: { score } }],
  }))
  const competition = {
    judgingStages: ["PRELIMINARY", "OVERALL_FINAL"],
    preliminaryAdvances: 2,
    categoryFinalAdvances: 1,
  }
  const props = {
    competition,
    workspace: { rounds, entries, sites },
    versions: [],
    onSave: async () => {},
    onClose: () => {},
  }
  const markup = renderToStaticMarkup(createElement(RoundEditor, props))
  const selected = (id) => markup.match(new RegExp(`<input[^>]*value="${id}"[^>]*>`))?.[0].includes("checked")
  assert.equal(selected("a"), true)
  assert.equal(selected("b"), false)
  assert.equal(selected("c"), false)
  assert.equal(selected("d"), true)
  assert.equal(selected("e"), true)
  assert.match(markup, /tie at the qualification boundary/)
  const open = renderToStaticMarkup(
    createElement(RoundEditor, {
      ...props,
      workspace: { ...props.workspace, rounds: [{ ...rounds[0], closed: false }, rounds[1]] },
    }),
  )
  assert.doesNotMatch(open, /name="entryId"/)
  const missing = renderToStaticMarkup(
    createElement(RoundEditor, {
      ...props,
      workspace: {
        ...props.workspace,
        entries: entries.map((entry) => (entry.id === "a" ? { ...entry, assignments: [] } : entry)),
      },
    }),
  )
  assert.match(missing, /Every entry in the previous stage must have a valid score/)
  assert.match(missing, /<button disabled=""[^>]*>Save<\/button>/)
  const disqualified = renderToStaticMarkup(
    createElement(RoundEditor, {
      ...props,
      workspace: {
        ...props.workspace,
        entries: entries.map((entry) => (entry.id === "c" ? { ...entry, disqualificationComment: "Reason" } : entry)),
      },
    }),
  )
  assert.doesNotMatch(disqualified, /value="c"/)
})

test("language selection persists and resolves named messages and interpolated values", () => {
  setLanguage("nb")
  assert.equal(document.documentElement.lang, "nb")
  assert.equal(t("signIn"), "Logg inn")
  assert.equal(t("pageOf", { page: 2, total: 4 }), "Side 2 av 4")
  setLanguage("en")
  assert.equal(document.documentElement.lang, "en-GB")
  assert.equal(storage.get("bryggekonkurranse-language"), "en")
  assert.equal(t("signIn"), "Sign in")
  assert.equal(t("pageOf", { page: 2, total: 4 }), "Page 2 of 4")
  assert.equal(t("editNamedUser", { name: "Konkurranser" }), "Edit Konkurranser")
})

test("flag buttons show the selected language and accessible names", async () => {
  const { Header } = await server.ssrLoadModule("/src/app/header/Header.tsx")
  const props = {
    isAdmin: false,
    signedIn: undefined,
    logoutDisabled: false,
    logoutFailed: false,
    onLogout: () => {},
  }
  for (const [language, group, norwegian, english] of [
    ["nb", "Språk", "Norsk", "Engelsk"],
    ["en", "Language", "Norwegian", "English"],
  ]) {
    setLanguage(language)
    const markup = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(Header, props)))
    assert.match(markup, new RegExp(`<fieldset aria-label="${group}"`))
    assert.match(markup, new RegExp(`aria-label="${norwegian}" aria-pressed="${language === "nb"}"`))
    assert.match(markup, new RegExp(`aria-label="${english}" aria-pressed="${language === "en"}"`))
    assert.equal((markup.match(/<svg aria-hidden="true"/g) ?? []).length, 2)
  }
})

test("language stays in the masthead outside the collapsed navigation", async () => {
  const { Header } = await server.ssrLoadModule("/src/app/header/Header.tsx")
  setLanguage("nb")
  for (const [signedIn, lastAction] of [
    [true, "Logg ut"],
    [false, "Opprett konto"],
    [undefined, null],
  ]) {
    const markup = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(Header, {
          isAdmin: false,
          signedIn,
          logoutDisabled: false,
          logoutFailed: false,
          onLogout: () => {},
        }),
      ),
    )
    const selector = markup.indexOf('<fieldset aria-label="Språk"')
    assert.ok(selector >= 0)
    const menu = markup.match(/<details[^>]*>[\s\S]*?<\/details>/)?.[0]
    if (lastAction) {
      assert.ok(menu)
      assert.match(menu, /<summary aria-label="Hovedmeny"/)
      assert.match(menu, /<nav aria-label="Hovedmeny"/)
      assert.doesNotMatch(menu, /<details[^>]* open/)
      assert.ok(menu.includes(lastAction))
      assert.ok(!menu.includes('<fieldset aria-label="Språk"'))
      assert.ok(selector < markup.indexOf("<details"))
    } else {
      assert.equal(menu, undefined)
    }
  }
})

test("English text uses British spelling", () => {
  setLanguage("en")
  assert.equal(t("color"), "Colour")
  assert.equal(t("flavor"), "Flavour")
  assert.equal(t("organizer"), "Organiser")
  assert.equal(t("postalCode"), "Postcode")
  assert.equal(t("oxidized"), "Oxidised")
})

test("competition judging is available only to authorised organisers", async () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" })
  globalThis.window = dom.window
  globalThis.document = dom.window.document
  Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true })
  const { configureStore } = await import("@reduxjs/toolkit")
  const { Provider } = await import("react-redux")
  const { Outlet, Route, Routes } = await import("react-router")
  const { authApi } = await server.ssrLoadModule("/src/features/auth/sessionApi.ts")
  const { Competitions } = await server.ssrLoadModule("/src/features/competitions/Competitions.tsx")
  const { render, cleanup, within, waitFor } = await import("@testing-library/react")
  const { default: userEvent } = await import("@testing-library/user-event")
  setLanguage("nb")
  const store = configureStore({
    reducer: { [authApi.reducerPath]: authApi.reducer },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(authApi.middleware),
  })
  const competition = {
    id: "competition-1",
    organizationId: "org",
    organizerId: "owner",
    coOrganizerIds: ["assigned"],
    name: "Konkurranse",
    status: "PLANNING",
    styleVersions: [],
  }
  const entry = {
    id: "entry-1",
    name: "Uplanlagt bidrag",
    style: { categoryNumber: 1, code: "1A", name: "Stil", guidelineName: "Samling", versionLabel: "2025" },
    assignments: [],
    ineligibleJudgeIds: [],
  }
  const workspace = {
    entries: [entry],
    judges: [{ id: "judge", name: "Dommernavn" }],
    sites: [{ id: "site", name: "Sted", versionId: "version", categoryNumber: 1, judgeIds: ["judge"] }],
    rounds: [
      {
        id: "round",
        siteId: "site",
        name: "Rundenavn",
        stage: "PRELIMINARY",
        closed: false,
        entryIds: [],
        ineligibleJudgeIds: [],
      },
    ],
    historicalSites: [],
    panels: [],
  }
  await store.dispatch(authApi.util.upsertQueryData("competitions", "org", [competition]))
  await store.dispatch(authApi.util.upsertQueryData("judgingWorkspace", competition.id, workspace))
  const originalFetch = globalThis.fetch
  globalThis.fetch = async (request) => {
    const path = new URL(request.url).pathname
    const payload =
      path === "/api/v1/competitions/competition-1/judging"
        ? workspace
        : path === "/api/v1/competitions"
          ? [competition]
          : null
    if (payload === null) throw new Error(`Unexpected request: ${request.method} ${path}`)
    return new Response(JSON.stringify(payload), { headers: { "content-type": "application/json" } })
  }
  const viewFor = (id, roles) => {
    const profile = {
      id,
      roles: roles.includes("BREWER") ? roles : [],
      organizations: [{ id: "org", name: "Demo", roles }],
    }
    return render(
      createElement(
        Provider,
        { store },
        createElement(
          MemoryRouter,
          { initialEntries: ["/konkurranser?konkurranse=competition-1"] },
          createElement(
            Routes,
            null,
            createElement(
              Route,
              { element: createElement(Outlet, { context: { profile, refreshSession: async () => {} } }) },
              createElement(Route, {
                path: "*",
                element: createElement(Competitions, { profile, refreshSession: async () => {} }),
              }),
            ),
          ),
        ),
      ),
    )
  }
  try {
    for (const id of ["owner", "assigned"]) {
      const view = viewFor(id, ["ORGANIZER"])
      const user = userEvent.setup()
      await act(async () => user.click(await within(view.container).findByRole("tab", { name: "Bedømmingsplan" })))
      await waitFor(() => assert.match(view.container.textContent, /Rundenavn/))
      assert.match(view.container.textContent, /Dommernavn/)
      assert.match(view.container.textContent, /Uplanlagt bidrag/)
      assert.equal(view.container.textContent.includes("Administrer arrangører"), id === "owner")
      view.unmount()
    }
    const admin = viewFor("admin", ["ADMIN"])
    assert.ok(within(admin.container).getByRole("button", { name: "Administrer arrangører" }))
    admin.unmount()
    const other = viewFor("other", ["ORGANIZER"])
    assert.ok(within(other.container).getByRole("tab", { name: "Resultater" }))
    assert.equal(within(other.container).queryByRole("tab", { name: "Bedømmingsplan" }), null)
    other.unmount()
    const brewer = viewFor("assigned", ["BREWER"])
    assert.equal(within(brewer.container).queryByRole("tab", { name: "Bedømmingsplan" }), null)
    brewer.unmount()
  } finally {
    cleanup()
    globalThis.fetch = originalFetch
    dom.window.close()
  }
})

test("profile labels mark required fields without marking optional fields", async () => {
  setLanguage("nb")
  const { ProfileInputs } = await server.ssrLoadModule("/src/features/profile/ProfileInputs.tsx")
  const markup = renderToStaticMarkup(
    createElement(ProfileInputs, {
      registerField: (name) => ({ name, onChange: () => {}, onBlur: () => {}, ref: () => {} }),
      errors: {},
    }),
  )
  assert.match(markup, /Fornavn<span aria-hidden="true"> \*<\/span>/)
  assert.match(markup, /Mellomnavn<\/span>/)
  assert.match(markup, /Bryggerinavn<\/span>/)
  assert.doesNotMatch(markup, /\(valgfritt\)/)
})

test("phone number requires exactly eight digits", async () => {
  const { profileSchema } = await server.ssrLoadModule("/src/features/profile/profileSchema.ts")
  const profile = {
    first_name: "Ola",
    middle_name: "",
    last_name: "Nordmann",
    address: "Gate 1",
    zip: "0001",
    city: "Oslo",
    phone: "+47 999 99 999",
    email: "ola@example.test",
    judge_qualifications: [],
  }
  assert.equal(profileSchema.safeParse(profile).success, true)
  assert.equal(profileSchema.safeParse({ ...profile, brewery_name: "x".repeat(161) }).success, false)
  for (const phone of ["1234567", "123456789", "1234abcd", "+47 1234", "1234 5678"]) {
    const result = profileSchema.safeParse({ ...profile, phone })
    assert.equal(result.success, false, phone)
    assert.ok(
      result.error.issues.some((issue) => issue.path[0] === "phone"),
      phone,
    )
  }
  assert.equal(profileSchema.safeParse({ ...profile, phone: "+47 999 99 999" }).success, true)
  assert.equal(profileSchema.safeParse({ ...profile, phone: "+1 213 373 4253" }).success, true)
})

test("dates and times follow the selected language without shifting date-only values", async () => {
  const { formatDate, formatDateTime, osloDateInputValue } = await server.ssrLoadModule("/src/shared/formatDate.ts")
  const { EntryMeasurementsDetails } = await server.ssrLoadModule(
    "/src/features/competitions/EntrySubmittedDetails.tsx",
  )
  const timestamp = "2026-11-24T15:45:00Z"
  const originalTimeZone = process.env.TZ
  process.env.TZ = "Pacific/Honolulu"
  try {
    for (const [language, locale, expectedDate] of [
      ["nb", "nb-NO", "24. november 2026"],
      ["en", "en-GB", "24 November 2026"],
    ]) {
      setLanguage(language)
      assert.equal(formatDate("2026-11-24"), expectedDate)
      assert.equal(
        formatDateTime(timestamp),
        new Intl.DateTimeFormat(locale, {
          dateStyle: "long",
          timeStyle: "short",
          timeZone: "Europe/Oslo",
        }).format(new Date(timestamp)),
      )
      const markup = renderToStaticMarkup(
        createElement(EntryMeasurementsDetails, { measurements: { brewDate: "2026-11-24" } }),
      )
      assert.match(markup, new RegExp(`<time dateTime="2026-11-24">${expectedDate}</time>`, "i"))
      assert.equal(osloDateInputValue(new Date("2026-11-24T23:30:00Z")), "2026-11-25")
      assert.equal(osloDateInputValue(new Date("2026-06-24T22:30:00Z")), "2026-06-25")
    }
  } finally {
    if (originalTimeZone === undefined) delete process.env.TZ
    else process.env.TZ = originalTimeZone
  }
})

test("dynamic messages interpolate values in both languages", () => {
  for (const [language, expected] of [
    [
      "nb",
      [
        "Poeng (0–15)",
        "3 bedømminger gjenstår.",
        "Versjon V1 av Samling velges automatisk når samlingen legges til i en konkurranse.",
      ],
    ],
    [
      "en",
      [
        "Score (0–15)",
        "3 reviews remaining.",
        "Version V1 of Samling is selected automatically when the collection is added to a competition.",
      ],
    ],
  ]) {
    setLanguage(language)
    assert.equal(t("scoreRange", { maximum: 15 }), expected[0])
    assert.equal(t("remainingReviews", { count: 3 }), expected[1])
    assert.equal(t("defaultVersionDescription", { version: "V1", collection: "Samling" }), expected[2])
  }
})

test("judging criteria display their actual score limits", async () => {
  setLanguage("nb")
  const { JudgeSheetFields } = await server.ssrLoadModule("/src/features/judging/JudgeSheet.tsx")
  for (const [language, label] of [
    ["nb", "Poeng"],
    ["en", "Score"],
  ]) {
    setLanguage(language)
    const markup = renderToStaticMarkup(createElement(JudgeSheetFields))
    for (const maximum of [5, 15, 25]) {
      assert.match(markup, new RegExp(`${label} \\(0–${maximum}\\).*?max="${maximum}"`))
    }
  }
})

test("Vite resolves the development entry without a custom JSX runtime", async () => {
  const entry = await server.transformRequest("/src/main.tsx")
  assert.ok(entry)
  assert.doesNotMatch(entry.code, /i18n\/jsx-dev-runtime/)
})

test("UI labels are translated without translating user-provided content", async () => {
  setLanguage("en")
  const { UserTable } = await server.ssrLoadModule("/src/features/admin/UserTable.tsx")
  const markup = renderToStaticMarkup(
    createElement(
      MemoryRouter,
      null,
      createElement(UserTable, {
        users: [{ id: "1", displayName: "Konkurranser", roles: [], profile: { email: "user@example.com" } }],
        currentUserId: "2",
        onEdit: () => {},
        onDelete: () => {},
        onToggleJudgeActive: () => {},
      }),
    ),
  )
  assert.match(markup, /Search users/)
  assert.match(markup, />Konkurranser</)
  assert.doesNotMatch(markup, />Competitions</)
})

test("validation messages use the selected language", async () => {
  const { passwordSchema, localizedValidationError } = await server.ssrLoadModule(
    "/src/features/auth/localCredentials.ts",
  )
  setLanguage("nb")
  const norwegian = passwordSchema.safeParse({ password: "short" }, { error: localizedValidationError })
  assert.equal(norwegian.success, false)
  assert.equal(norwegian.error.issues[0].message, "Bruk minst 12 tegn.")
  setLanguage("en")
  const english = passwordSchema.safeParse({ password: "short" }, { error: localizedValidationError })
  assert.equal(english.success, false)
  assert.equal(english.error.issues[0].message, "Use at least 12 characters.")
})

test("frontend JSX does not contain hard-coded interface text", async () => {
  const textAttributes = new Set([
    "alt",
    "aria-label",
    "aria-description",
    "caption",
    "conflictMessage",
    "label",
    "message",
    "placeholder",
    "submitLabel",
    "title",
  ])
  const failures = []
  const check = async (directory) => {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name)
      if (entry.isDirectory()) {
        if (entry.name !== "generated" && entry.name !== "i18n") await check(path)
        // Startup needs a small bilingual error message before translations have loaded.
      } else if (/\.(ts|tsx)$/.test(entry.name) && path !== "src/main.tsx") {
        const source = ts.createSourceFile(
          path,
          await readFile(path, "utf8"),
          ts.ScriptTarget.Latest,
          true,
          entry.name.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
        )
        const visit = (node) => {
          if (
            (ts.isJsxText(node) && /\p{L}/u.test(node.text)) ||
            (ts.isJsxAttribute(node) &&
              textAttributes.has(node.name.getText(source)) &&
              node.initializer &&
              ts.isStringLiteral(node.initializer))
          ) {
            failures.push(`${path}:${source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1}`)
          }
          ts.forEachChild(node, visit)
        }
        visit(source)
      }
    }
  }
  await check("src")
  assert.deepEqual(failures, [])
})
