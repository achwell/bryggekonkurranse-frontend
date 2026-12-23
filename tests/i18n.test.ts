// @vitest-environment node

import assert from "node:assert/strict"
import { readdir, readFile } from "node:fs/promises"
import { join } from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { MemoryRouter, Outlet, Route, Routes } from "react-router"
import ts from "typescript"
import { createServer } from "vite"
import { beforeAll, test } from "vitest"

import { readCatalog } from "../scripts/message-catalogs.mjs"
import type { Language } from "../src/i18n/language"

const storage = new Map<string, string>()
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  },
})
Object.defineProperty(globalThis, "document", {
  configurable: true,
  value: { documentElement: { lang: "" } },
})
Object.defineProperty(globalThis, "window", {
  configurable: true,
  value: { location: { origin: "http://localhost" } },
})

let t: typeof import("../src/i18n/messages.ts").t
let setLanguage: typeof import("../src/i18n/language.ts").setLanguage
let en: Awaited<ReturnType<typeof readCatalog>>

beforeAll(async () => {
  ;({ t } = await import("../src/i18n/messages.ts"))
  ;({ setLanguage } = await import("../src/i18n/language.ts"))
  en = await readCatalog("en")
  const { installMessages } = await import("../src/i18n/messages.ts")
  installMessages("en", en)
  installMessages("nb", await readCatalog("nb"))
})

test("translations are loaded from the backend and invalid responses fail explicitly", async () => {
  const { installMessages, loadMessages } = await import("../src/i18n/messages.ts")
  const originalFetch = globalThis.fetch
  try {
    let requested: RequestInfo | URL | undefined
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
  const { Component: HomeRoute } = await import("../src/app/routes/HomeRoute.tsx")
  const { t: translate } = await import("../src/i18n/messages.ts")
  const session = { profile: null, checkingSession: false, refreshSession: async () => {} }
  const SessionOutlet = () => createElement(Outlet, { context: session })

  for (const language of ["nb", "en"] as const) {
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
  const { RoundEditor } = await import("../src/features/judging/RoundEditor.tsx")
  setLanguage("en")
  const sites = [
    { id: "site1", versionId: "v", categoryNumber: 1, name: "One", judgeIds: [] },
    { id: "site2", versionId: "v", categoryNumber: 2, name: "Two", judgeIds: [] },
  ]
  const rounds: import("../src/api/generated/types.gen").JudgingRound[] = [
    {
      id: "r1",
      siteId: "site1",
      stage: "PRELIMINARY",
      name: "One",
      closed: true,
      entryIds: ["a", "b", "c"],
      ineligibleJudgeIds: [],
      panelJudgeIds: [],
      panelManaged: false,
    },
    {
      id: "r2",
      siteId: "site2",
      stage: "PRELIMINARY",
      name: "Two",
      closed: true,
      entryIds: ["d", "e"],
      ineligibleJudgeIds: [],
      panelJudgeIds: [],
      panelManaged: false,
    },
  ]
  const entries: import("../src/api/generated/types.gen").JudgingEntry[] = (
    [
      ["a", 1, 50, "r1"],
      ["b", 1, 40, "r1"],
      ["c", 1, 40, "r1"],
      ["d", 2, 48, "r2"],
      ["e", 2, 47, "r2"],
    ] as [string, number, number, string][]
  ).map(([id, categoryNumber, score, roundId]) => ({
    id,
    name: id,
    style: {
      styleId: "style",
      versionId: "v",
      guidelineName: "Guide",
      versionLabel: "V",
      categoryNumber,
      categoryName: `Category ${categoryNumber}`,
      code: "A",
      name: "Style",
    },
    ineligibleJudgeIds: [],
    assignments: [
      {
        id: `${id}-assignment`,
        judge: { id: "judge", name: "Judge" },
        round: { id: roundId, name: "Round", siteName: "Site", stage: "PRELIMINARY", closed: true },
        ineligible: false,
        review: { score },
      },
    ],
  }))
  const competition: import("../src/api/generated/types.gen").CompetitionDetails = {
    id: "competition",
    name: "Competition",
    openToAllBrewers: true,
    styleVersions: [],
    coOrganizerIds: [],
    judgingStages: ["PRELIMINARY", "OVERALL_FINAL"],
    preliminaryAdvances: 2,
    categoryFinalAdvances: 1,
    shareCategoryReviews: false,
    showJudgeNames: false,
    status: "JUDGING",
    hasEntries: true,
    hasJudgingBeenDone: true,
    readyForJudging: true,
  }
  const props = {
    competition,
    workspace: { rounds, entries, sites, judges: [], historicalSites: [], disqualificationAllowed: true, panels: [] },
    versions: [],
    onSave: async () => {},
    onClose: () => {},
  }
  const markup = renderToStaticMarkup(createElement(RoundEditor, props))
  const selected = (id: string) => markup.match(new RegExp(`<input[^>]*value="${id}"[^>]*>`))?.[0].includes("checked")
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
  const { Header } = await import("../src/app/header/Header.tsx")
  const props = {
    organizations: [],
    isAdmin: false,
    isMaster: false,
    signedIn: undefined,
    logoutDisabled: false,
    logoutFailed: false,
    onLogout: () => {},
  }
  for (const [language, group, norwegian, english] of [
    ["nb", "Språk", "Norsk", "Engelsk"],
    ["en", "Language", "Norwegian", "English"],
  ] as [Language, string, string, string][]) {
    setLanguage(language)
    const markup = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(Header, props)))
    assert.match(markup, new RegExp(`<fieldset aria-label="${group}"`))
    assert.match(markup, new RegExp(`aria-label="${norwegian}" aria-pressed="${language === "nb"}"`))
    assert.match(markup, new RegExp(`aria-label="${english}" aria-pressed="${language === "en"}"`))
    assert.equal((markup.match(/<svg aria-hidden="true"/g) ?? []).length, 2)
  }
})

test("language stays in the masthead outside the collapsed navigation", async () => {
  const { Header } = await import("../src/app/header/Header.tsx")
  setLanguage("nb")
  for (const [signedIn, lastAction] of [
    [true, "Logg ut"],
    [false, "Opprett konto"],
    [undefined, null],
  ] as [boolean | undefined, string | null][]) {
    const markup = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(Header, {
          organizations: [],
          isAdmin: false,
          isMaster: false,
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

test("profile labels mark required fields without marking optional fields", async () => {
  setLanguage("nb")
  const { ProfileInputs } = await import("../src/features/profile/ProfileInputs.tsx")
  const markup = renderToStaticMarkup(
    createElement(ProfileInputs, {
      registerField: (name: string) => ({ name, onChange: async () => {}, onBlur: async () => {}, ref: () => {} }),
      errors: {},
    }),
  )
  assert.match(markup, /Fornavn<span aria-hidden="true"> \*<\/span>/)
  assert.match(markup, /Mellomnavn<\/span>/)
  assert.match(markup, /Bryggerinavn<\/span>/)
  assert.doesNotMatch(markup, /\(valgfritt\)/)
})

test("phone number requires exactly eight digits", async () => {
  const { profileSchema } = await import("../src/features/profile/profileSchema.ts")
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
      result.error.issues.some((issue: { path: PropertyKey[] }) => issue.path[0] === "phone"),
      phone,
    )
  }
  assert.equal(profileSchema.safeParse({ ...profile, phone: "+47 999 99 999" }).success, true)
  assert.equal(profileSchema.safeParse({ ...profile, phone: "+1 213 373 4253" }).success, true)
})

test("dates and times follow the selected language without shifting date-only values", async () => {
  const { formatDate, formatDateTime, osloDateInputValue } = await import("../src/shared/formatDate.ts")
  const { EntryMeasurementsDetails } = await import("../src/features/competitions/EntrySubmittedDetails.tsx")
  const timestamp = "2026-11-24T15:45:00Z"
  const originalTimeZone = process.env.TZ
  process.env.TZ = "Pacific/Honolulu"
  try {
    for (const [language, locale, expectedDate] of [
      ["nb", "nb-NO", "24. november 2026"],
      ["en", "en-GB", "24 November 2026"],
    ] as [Language, string, string][]) {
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
  ] as [Language, [string, string, string]][]) {
    setLanguage(language)
    assert.equal(t("scoreRange", { maximum: 15 }), expected[0])
    assert.equal(t("remainingReviews", { count: 3 }), expected[1])
    assert.equal(t("defaultVersionDescription", { version: "V1", collection: "Samling" }), expected[2])
  }
})

test("judging criteria display their actual score limits", async () => {
  setLanguage("nb")
  const { JudgeSheetFields } = await import("../src/features/judging/JudgeSheet.tsx")
  for (const [language, label] of [
    ["nb", "Poeng"],
    ["en", "Score"],
  ] as [Language, string][]) {
    setLanguage(language)
    const markup = renderToStaticMarkup(createElement(JudgeSheetFields))
    for (const maximum of [5, 15, 25]) {
      assert.match(markup, new RegExp(`${label} \\(0–${maximum}\\).*?max="${maximum}"`))
    }
  }
})

test("Vite resolves the development entry without a custom JSX runtime", async () => {
  const server = await createServer({
    server: { middlewareMode: true, preTransformRequests: false, ws: false },
    appType: "custom",
  })
  try {
    const entry = await server.transformRequest("/src/main.tsx")
    assert.ok(entry)
    assert.doesNotMatch(entry.code, /i18n\/jsx-dev-runtime/)
  } finally {
    await server.close()
  }
})

test("UI labels are translated without translating user-provided content", async () => {
  setLanguage("en")
  const { UserTable } = await import("../src/features/admin/UserTable.tsx")
  const markup = renderToStaticMarkup(
    createElement(
      MemoryRouter,
      null,
      createElement(UserTable, {
        users: [
          {
            id: "1",
            displayName: "Konkurranser",
            roles: [],
            organizations: [],
            judgeQualifications: [],
            judgeActive: true,
            locked: false,
            profile: {
              first_name: null,
              last_name: null,
              address: null,
              zip: null,
              city: null,
              phone: null,
              email: "user@example.com",
              judge_qualifications: [],
            },
          },
        ],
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
  const { passwordSchema, localizedValidationError } = await import("../src/features/auth/localCredentials.ts")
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
  const failures: string[] = []
  const check = async (directory: string): Promise<void> => {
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
        const visit = (node: ts.Node): void => {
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
