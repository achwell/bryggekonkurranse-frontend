import assert from "node:assert/strict"
import { execFileSync, spawn } from "node:child_process"
import { randomBytes, randomUUID } from "node:crypto"
import { once } from "node:events"
import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { setTimeout as delay } from "node:timers/promises"

import { preview } from "vite"

const [backendPort, temp, database, archivedCompetitionId, competitionId] = process.argv.slice(2)
const competitionName = execFileSync(
  "mariadb",
  [
    "--no-defaults",
    `--socket=${join(temp, "db.sock")}`,
    "--user=root",
    database,
    "-N",
    "-e",
    `SELECT name FROM competitions WHERE id = '${competitionId}'`,
  ],
  { encoding: "utf8" },
).trim()
const rounds = JSON.parse(await readFile(join(temp, "rounds.json"), "utf8"))
const endpoint = `/api/v1/competitions/${archivedCompetitionId}/results`
const competitionPage = `/konkurranser?konkurranse=${archivedCompetitionId}`
const resultsSelector = 'section[aria-label="Resultater"]'

const waitFor = async <T>(description: string, probe: () => T | Promise<T>): Promise<NonNullable<T>> => {
  for (let attempt = 0; attempt < 100; attempt++) {
    const value = await probe()
    if (value) return value
    await delay(100)
  }
  throw new Error(`Timed out waiting for ${description}`)
}

let blockedModule: string | undefined
let activeCompetitionName: string | undefined
const frontend = await preview({
  configFile: false,
  plugins: [
    {
      name: "bryggetest-module-failure",
      configurePreviewServer: (server) => {
        server.middlewares.use((request, response, next) => {
          if (!blockedModule || !request.url?.startsWith(`/assets/${blockedModule}-`)) return next()
          response.writeHead(503, { "Cache-Control": "no-store" })
          response.end()
        })
      },
    },
  ],
  preview: {
    host: "127.0.0.1",
    port: 0,
    proxy: { "/api": `http://127.0.0.1:${backendPort}` },
  },
})
const address = frontend.httpServer.address()
assert.ok(address && typeof address !== "string")
const base = `http://127.0.0.1:${address.port}`
let chrome
let socket: WebSocket | undefined
let demoPassword: string | undefined

try {
  const profile = join(temp, "chrome")
  chrome = spawn(
    process.env.CHROME_BIN ?? "chromium",
    [
      "--headless",
      "--disable-background-networking",
      "--no-first-run",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "ignore"] },
  )
  const [debugPort] = await Promise.race([
    once(chrome, "exit").then(([code]) => {
      throw new Error(`Chrome exited with status ${code}`)
    }),
    waitFor("Chrome's DevTools port", async () => {
      const file = await readFile(join(profile, "DevToolsActivePort"), "utf8").catch(() => "")
      return file && file.split("\n")
    }),
  ])
  const pages: { type: string; webSocketDebuggerUrl: string }[] = await (
    await fetch(`http://127.0.0.1:${debugPort}/json/list`)
  ).json()
  const page = pages.find(({ type }) => type === "page")
  assert.ok(page)
  socket = new WebSocket(page.webSocketDebuggerUrl)
  const devtools = socket
  await Promise.race([
    once(socket, "open"),
    once(socket, "error").then(() => {
      throw new Error("Could not connect to Chrome")
    }),
  ])
  let nextId = 0
  type DevtoolsResponse = {
    id: number
    result?: { result?: { value?: unknown }; exceptionDetails?: unknown }
    error?: unknown
  }
  const pending = new Map<number, (response: DevtoolsResponse) => void>()
  socket.addEventListener("message", ({ data }) => {
    const response: DevtoolsResponse = JSON.parse(data)
    pending.get(response.id)?.(response)
    pending.delete(response.id)
  })

  const send = (method: string, params?: Record<string, unknown>) =>
    new Promise<DevtoolsResponse>((resolve) => {
      const id = ++nextId
      pending.set(id, resolve)
      devtools.send(JSON.stringify({ id, method, params }))
    })
  const evaluate = async <T = unknown>(expression: string): Promise<T> => {
    const { result, error } = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })
    assert.ok(!error, JSON.stringify(error))
    assert.ok(result)
    assert.ok(!result.exceptionDetails, JSON.stringify(result.exceptionDetails))
    assert.ok(result.result)
    return result.result.value as T
  }

  const signIn = async (email: string, password = demoPassword) => {
    await send("Page.navigate", { url: `${base}/innlogging` })
    await waitFor("the login form", () => evaluate('!!document.querySelector("input[type=password]")'))
    await evaluate(`(() => {
      const form = document.querySelector("input[type=password]").form
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set
      for (const [type, value] of [["email", ${JSON.stringify(email)}], ["password", ${JSON.stringify(password)}]]) {
        const input = form.querySelector("input[type=" + type + "]")
        setValue.call(input, value)
        input.dispatchEvent(new Event("input", { bubbles: true }))
      }
      form.requestSubmit()
    })()`)
    await waitFor(`${email} to sign in`, () =>
      evaluate(`fetch("/api/v1/auth/me").then(async response =>
      response.ok && (await response.json()).profile.email === ${JSON.stringify(email)}
    )`),
    )
  }
  const logout = async () =>
    evaluate(`(async () => {
      const csrf = await fetch('/api/v1/auth/csrf').then(response => response.json())
      return fetch('/api/v1/auth/logout', { method: 'POST', headers: { [csrf.headerName]: csrf.token } }).then(response => response.status)
    })()`)

  const retryPage = () =>
    evaluate(
      `Array.from(document.querySelectorAll("main button")).find(button => button.textContent.trim() === "Prøv igjen").click()`,
    )
  const assertRouteRetry = async ({
    module,
    url,
    message,
    recovered,
  }: {
    module: string
    url: string
    message: string
    recovered: () => unknown
  }) => {
    blockedModule = module
    await send("Page.navigate", { url })
    await waitFor(`the error for ${module}`, () =>
      evaluate(`location.href === ${JSON.stringify(url)} &&
        document.querySelector('main [role="alert"]')?.textContent.includes(${JSON.stringify(message)})`),
    ).catch(async (error) => {
      throw new Error(
        await evaluate<string>(`JSON.stringify({
        location: location.href,
        body: document.body.innerText.slice(0, 600),
      })`),
        { cause: error },
      )
    })
    assert.equal(await evaluate("location.href"), url)
    blockedModule = undefined
    await retryPage()
    await waitFor(`${module} to recover after retry`, recovered)
    assert.equal(await evaluate("location.href"), url)
  }
  const menuNavigate = (path: string) =>
    evaluate(`(() => {
      const menu = document.querySelector("header details")
      if (!menu) {
        const mobileLink = document.querySelector(
          ${JSON.stringify(`.mobile__bottom-nav a[href="${path}"]`)},
        )
        if (mobileLink) mobileLink.click()
        else location.assign(${JSON.stringify(path)})
        return
      }
      menu.querySelector("summary").click()
      menu.querySelector(${JSON.stringify(`nav a[href="${path}"]`)}).click()
    })()`)

  const pressKey = async (key: "Tab" | "Enter" | "Escape" | "Space") => {
    const windowsVirtualKeyCode = { Tab: 9, Enter: 13, Escape: 27, Space: 32 }[key]
    const eventKey = key === "Space" ? " " : key
    const code = key === "Space" ? "Space" : key
    await send("Input.dispatchKeyEvent", {
      type: key === "Enter" || key === "Space" ? "keyDown" : "rawKeyDown",
      key: eventKey,
      code,
      windowsVirtualKeyCode,
      text: key === "Enter" ? "\r" : undefined,
    })
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: eventKey, code, windowsVirtualKeyCode })
  }
  const focus = (selector: string) => evaluate(`document.querySelector(${JSON.stringify(selector)}).focus()`)
  const isFocused = (selector: string) => evaluate(`document.activeElement.matches(${JSON.stringify(selector)})`)

  const assertWithinViewport = async (selector: string) => {
    const outside = await evaluate(`Array.from(document.querySelectorAll(${JSON.stringify(selector)}))
      .filter(element => element.getClientRects().length)
      .filter(element => {
        const { left, right } = element.getBoundingClientRect()
        return left < -1 || right > innerWidth + 1
      })
      .map(element => element.textContent.trim())`)
    assert.deepEqual(outside, [], selector)
    assert.ok(await evaluate("document.documentElement.scrollWidth <= innerWidth"), "Page scrolls horizontally")
  }

  await send("Emulation.setDeviceMetricsOverride", { width: 320, height: 568, deviceScaleFactor: 2, mobile: true })
  execFileSync("mariadb", [
    "--no-defaults",
    `--socket=${join(temp, "db.sock")}`,
    "--user=root",
    database,
    "-e",
    `INSERT IGNORE INTO organization_memberships (id, organization_id, user_id, role)
     SELECT UUID(), '00000000-0000-0000-0000-000000000001', id, 'ADMIN'
     FROM app_users
     WHERE email = 'arrangor01@bryggetest.example';
     INSERT IGNORE INTO organizations (id, name, organization_number)
     VALUES ('00000000-0000-0000-0000-000000000002', 'Bryggetest organisasjon 2', '000000002');
    INSERT INTO competitions (id, organization_id, organizer_id, name)
     SELECT UUID(), organization_id, organizer_id, CONCAT('ZZ Bryggetest ', seq)
     FROM competitions JOIN seq_1_to_10 WHERE id = '${competitionId}';
     INSERT INTO competition_judging_stages (competition_id, stage, stage_position, advance_count)
     SELECT competition.id, stage, stage_position, advance_count
     FROM competitions competition CROSS JOIN competition_judging_stages source
     WHERE competition.name LIKE 'ZZ Bryggetest %' AND source.competition_id = '${competitionId}'`,
  ])
  await send("Network.setCacheDisabled", { cacheDisabled: true })
  const unknownPage = "/finnes-ikke/ukjent?fra=bryggetest"
  const visitUnknownPage = async () => {
    await send("Page.navigate", { url: base + unknownPage })
    await waitFor("the 404 page and its language selector", () =>
      evaluate(`location.pathname + location.search === ${JSON.stringify(unknownPage)} &&
        document.querySelector("main h1")?.textContent === "404 – Siden finnes ikke" &&
        !!document.querySelector('header fieldset[aria-label="Språk"] button')`),
    )
  }
  await visitUnknownPage()
  await send("Page.navigate", { url: base + "/registrering" })
  await waitFor("the registration route", () =>
    evaluate('location.pathname === "/registrering" && !!document.querySelector("main form")'),
  )
  await visitUnknownPage()
  const homeLink = 'main a[href="/"]'
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(homeLink)}).textContent`), "Til forsiden")
  await focus(homeLink)
  await pressKey("Enter")
  await waitFor("the home route from the 404 page", () =>
    evaluate('location.pathname === "/" && document.querySelector("main h1")?.textContent === "Bryggerkonkurranse"'),
  )

  await send("Page.navigate", { url: base + "/" })
  await waitFor("the demo landing page", () =>
    evaluate(`
    document.querySelector('main h2')?.textContent === "Demo-pålogging" &&
    document.querySelector('main details')?.textContent.includes("brygger01@bryggetest.example") &&
    !document.querySelector('main details')?.textContent.includes("axelwulff@mac.com")
  `),
  )
  await send("Page.navigate", { url: base + "/innlogging" })
  await waitFor("the sign-in page organization registration link", () =>
    evaluate(
      "!!document.querySelector('main a[href=\"/organisasjon/opprett\"]') && !!document.querySelector('main a[href=\"/#demo-login\"]')",
    ),
  )
  await evaluate(`document.querySelector('main a[href="/#demo-login"]').click()`)
  await waitFor("the demo entry linked from sign-in", () =>
    evaluate(
      'location.pathname === "/" && location.hash === "#demo-login" && !!document.querySelector("#demo-login button")',
    ),
  )
  const demoPasswordText = await evaluate<string>('document.querySelector("#demo-login details p")?.textContent')
  demoPassword = demoPasswordText.slice(demoPasswordText.lastIndexOf(":") + 1).trim()
  await evaluate('document.querySelector("#demo-login button").click()')
  await waitFor("demo sign-in from the sign-in page link", () =>
    evaluate(
      'fetch("/api/v1/auth/me").then(async response => response.ok && (await response.json()).profile.email === "brygger01@bryggetest.example")',
    ),
  )
  await send("Page.navigate", { url: base + "/typedefinisjoner" })
  await waitFor("the style collection selector", () =>
    evaluate(
      'document.querySelectorAll("main select").length >= 2 && document.querySelectorAll("main select")[0].options.length === 11',
    ),
  )
  const collections = await evaluate<{ id: string; name: string }[]>(
    `Array.from(document.querySelectorAll("main select")[0].options).slice(1).map(option => ({ id: option.value, name: option.textContent.trim() }))`,
  )
  const sortedCollectionNames = collections
    .map(({ name }) => name.replace(/\\s*\\(standard\\)$/, ""))
    .sort((left, right) => left.localeCompare(right, "nb", { sensitivity: "base" }))
  assert.deepEqual(
    collections.map(({ name }) => name.replace(/\\s*\\(standard\\)$/, "")),
    sortedCollectionNames,
    "Style collections should be alphabetized",
  )
  assert.equal(collections.length, 10, "Every bundled source should be listed")
  let checkedStyleVersions = 0
  for (const collection of collections) {
    await evaluate(`(() => {
      const select = document.querySelectorAll("main select")[0]
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(select, ${JSON.stringify(collection.id)})
      select.dispatchEvent(new Event("change", { bubbles: true }))
    })()`)
    await waitFor(`${collection.name} to load`, () =>
      evaluate(
        `document.querySelectorAll("main select")[0].value === ${JSON.stringify(collection.id)} && document.querySelectorAll("main select")[1].options.length > 1`,
      ),
    )
    const versions = await evaluate<{ id: string; label: string }[]>(
      'Array.from(document.querySelectorAll("main select")[1].options).slice(1).map(option => ({ id: option.value, label: option.textContent.trim() }))',
    )
    for (const version of versions) {
      await evaluate(`(() => {
        const select = document.querySelectorAll("main select")[1]
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(select, ${JSON.stringify(version.id)})
        select.dispatchEvent(new Event("change", { bubbles: true }))
      })()`)
      await waitFor(`${collection.name} ${version.label} styles to render`, () =>
        evaluate(
          `location.search.includes(${JSON.stringify(`versjon=${version.id}`)}) && !!document.querySelector("main tbody button[id^='style-row-']")`,
        ),
      )
      const firstStyle = await evaluate(`(() => {
        const button = document.querySelector("main tbody button[id^='style-row-']")
        const name = button.textContent.trim()
        button.click()
        return name
      })()`)
      await waitFor(`${collection.name} ${version.label} style details to show`, () =>
        evaluate(
          `document.querySelector("#style-details h3")?.textContent === ${JSON.stringify(firstStyle)} && document.querySelector("#style-details")?.textContent.includes(${JSON.stringify(firstStyle)})`,
        ),
      )
      checkedStyleVersions++
    }
  }
  assert.equal(checkedStyleVersions, 13, "Every version from every bundled source should render in the interface")
  console.log(
    `Typedefinisjoner: ${collections.length} kilder og ${checkedStyleVersions} versjoner bekreftet i nettleseren`,
  )
  assert.equal(await logout(), 204)
  await send("Page.navigate", { url: base + "/innlogging" })
  await waitFor("the sign-in page after demo verification", () =>
    evaluate('!!document.querySelector(`main a[href="/organisasjon/opprett"]`)'),
  )
  await evaluate(`document.querySelector('main a[href="/organisasjon/opprett"]').click()`)
  await waitFor("organization administrator registration", () =>
    evaluate(
      'location.pathname === "/organisasjon/opprett" && !!document.querySelector(\'input[name="organization.organizationNumber"]\')',
    ),
  )
  const createdAdminEmail = `e2e-org-admin-${randomUUID()}@example.test`
  const createdOrganizationName = `Nettleserorganisasjon ${randomUUID().slice(0, 8)}`
  const createdOrganizationNumber = "912345678"
  const createdAdminPassword = randomBytes(32).toString("base64url")
  await evaluate(`(() => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set
    const values = {
      "organization.name": ${JSON.stringify(createdOrganizationName)},
      "organization.organizationNumber": ${JSON.stringify(createdOrganizationNumber)},
      "profile.first_name": "Demo",
      "profile.last_name": "Administrator",
      "profile.address": "Testgata 1",
      "profile.zip": "0001",
      "profile.city": "Oslo",
      "profile.phone": "+47 999 99 999",
      "profile.email": ${JSON.stringify(createdAdminEmail)},
      emailConfirmation: ${JSON.stringify(createdAdminEmail)},
      password: ${JSON.stringify(createdAdminPassword)},
      passwordConfirmation: ${JSON.stringify(createdAdminPassword)}
    }
    for (const [name, value] of Object.entries(values)) {
      const input = document.querySelector('[name="' + name + '"]')
      setter.call(input, value)
      input.dispatchEvent(new Event("input", { bubbles: true }))
      input.dispatchEvent(new Event("change", { bubbles: true }))
    }
    const fileInput = document.querySelector('input[type="file"]')
    const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
    const bytes = Uint8Array.from(atob(png), character => character.charCodeAt(0))
    const transfer = new DataTransfer()
    transfer.items.add(new File([bytes], "logo.png", { type: "image/png" }))
    fileInput.files = transfer.files
    fileInput.dispatchEvent(new Event("change", { bubbles: true }))
  })()`)
  await evaluate("new Promise(resolve => setTimeout(resolve, 100))")
  await evaluate(`document.querySelector('main form button[type="submit"], main form button:not([type])').click()`)
  await waitFor("the organization and administrator account to be created", () =>
    evaluate(
      `location.pathname === "/innlogging" && document.querySelector('main output')?.textContent.includes("Organisasjonen og administratorkontoen er opprettet")`,
    ),
  ).catch(async (error) => {
    throw new Error(await evaluate<string>("location.pathname + ': ' + document.body.innerText.slice(0, 700)"), {
      cause: error,
    })
  })
  await signIn(createdAdminEmail, createdAdminPassword)
  const createdOrganizationProfile = await evaluate<import("../src/api/generated/types.gen").Profile>(
    `fetch("/api/v1/auth/me", { cache: "no-store" }).then(response => response.json())`,
  )
  const createdOrganization = createdOrganizationProfile.organizations.find(
    (organization) => organization.name === createdOrganizationName,
  )
  assert.ok(createdOrganization)
  assert.equal(createdOrganization.organizationNumber, createdOrganizationNumber)
  assert.equal(createdOrganization.roles.includes("ADMIN"), true)
  assert.match(createdOrganization.logoDataUrl ?? "", /^data:image\/png;base64,/)
  assert.equal(
    createdOrganizationProfile.organizations.some((organization) => organization.name === "Demo-organisasjon"),
    false,
  )
  // The first registered account is MASTER and can see several organizations.
  // Choose the newly created one in the masthead before checking its logo.
  await waitFor("the organization selector", () => evaluate(`!!document.querySelector("header select")`))
  await evaluate(`(() => {
    const selector = document.querySelector("header select")
    selector.value = ${JSON.stringify(createdOrganization.id)}
    selector.dispatchEvent(new Event("change", { bubbles: true }))
  })()`)
  await waitFor("the new organization to become active", () =>
    evaluate(`localStorage.getItem("selectedOrganizationId") === ${JSON.stringify(createdOrganization.id)} &&
      document.querySelector("header")?.innerText.includes(${JSON.stringify(createdOrganizationName)})`),
  )
  await waitFor("the new organization logo in the masthead", () =>
    evaluate(`document.querySelector('header a[href="/"] img')?.src.startsWith("data:image/png;base64,")`),
  ).catch(async (error) => {
    const state = await evaluate<string>(`(async () => JSON.stringify({
      selectedOrganizationId: localStorage.getItem("selectedOrganizationId"),
      header: document.querySelector("header")?.innerText,
      mastheadLogo: document.querySelector('header a[href="/"] img')?.src,
      profile: await fetch("/api/v1/auth/me", { cache: "no-store" }).then(response => response.json()).then(data => data.organizations)
    }))()`)
    throw new Error(state, { cause: error })
  })
  assert.equal(await logout(), 204)

  // Keep the seeded competition owner as the organiser's only organization
  // until the competition list coverage is complete. A second organization is
  // added below to exercise the masthead switcher and membership management.
  await evaluate(`localStorage.setItem("selectedOrganizationId", "00000000-0000-0000-0000-000000000001")`)
  await signIn("arrangor01@bryggetest.example")
  const search = 'main input[type="search"]'
  const findCompetition = `main a[data-competition-id="${competitionId}"]`
  const sortHeader = "main th[aria-sort]"
  const competitionListReady = `(() => {
    const toggle = document.querySelector("main #all-competitions button")
    return !!document.querySelector(${JSON.stringify(search)}) && (!toggle || toggle.getAttribute("aria-expanded") === "true")
  })()`
  const revealCompetitionList = async () => {
    if (await evaluate(competitionListReady)) return
    const point = await evaluate<{ x: number; y: number }>(`(() => {
      const rect = document.querySelector("main #all-competitions button").getBoundingClientRect()
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
    })()`)
    await send("Input.dispatchMouseEvent", { type: "mousePressed", ...point, button: "left", clickCount: 1 })
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", ...point, button: "left", clickCount: 1 })
  }
  await waitFor("the mobile all-competitions toggle", () =>
    evaluate(`!!document.querySelector("main #all-competitions button")`),
  )
  await revealCompetitionList()
  await waitFor("the competition list for the seeded organizer", () => evaluate(competitionListReady)).catch(
    async (error) => {
      throw new Error(
        await evaluate<string>(`JSON.stringify({
      location: location.pathname + location.search,
      body: document.body.innerText.slice(0, 800),
      main: document.querySelector("main")?.innerHTML.slice(0, 1200),
    })`),
        { cause: error },
      )
    },
  )

  await send("Emulation.setDeviceMetricsOverride", { width: 1024, height: 768, deviceScaleFactor: 1, mobile: false })
  await evaluate(`(() => {
    const input = document.querySelector(${JSON.stringify(search)})
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set
    setValue.call(input, ${JSON.stringify(competitionName)})
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })()`)
  await waitFor("the search to be saved in the URL", () =>
    evaluate(`new URL(location.href).searchParams.get("sok") === ${JSON.stringify(competitionName)}`),
  ).catch(async (error) => {
    throw new Error(
      await evaluate<string>(`JSON.stringify({
      location: location.href,
      searchValue: document.querySelector(${JSON.stringify(search)})?.value,
      main: document.querySelector("main")?.innerText.slice(0, 500),
    })`),
      { cause: error },
    )
  })
  await waitFor("the desktop competition sort button", () =>
    evaluate(`!!document.querySelector(${JSON.stringify(sortHeader + " button")})`),
  )
  await evaluate(`document.querySelector(${JSON.stringify(sortHeader + " button")}).click()`)
  await waitFor("descending competition names", () =>
    evaluate(`document.querySelector(${JSON.stringify(sortHeader)})?.ariaSort === "descending"`),
  )
  await waitFor("Bryggetest on the first page", () =>
    evaluate(`(() => {
      const links = Array.from(document.querySelectorAll("main tbody a"))
      return links.length === 1 && links.some(link => link.matches(${JSON.stringify(findCompetition)}))
    })()`),
  )
  activeCompetitionName = await evaluate<string>(
    `document.querySelector(${JSON.stringify(findCompetition)}).textContent.trim()`,
  )
  await evaluate(`document.querySelector(${JSON.stringify(findCompetition)}).click()`)
  const competitionSection = `main section[aria-label=${JSON.stringify(activeCompetitionName)}]`
  const backLink = `${competitionSection} button:last-child`
  await waitFor("the organiser's competition actions", () =>
    evaluate(
      `Array.from(document.querySelectorAll("main button")).some(button => button.textContent === "Rediger konkurranse")`,
    ),
  )
  const createButton =
    'Array.from(document.querySelectorAll("main button")).find(button => button.textContent === "Opprett konkurranse")'
  assert.equal(await evaluate(`!!(${createButton})`), false)
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(search)}).getClientRects().length`), 0)
  await assertWithinViewport(`${competitionSection} > div:first-child :is(button, a)`)
  assert.equal(
    await evaluate(
      `Array.from(document.querySelectorAll(${JSON.stringify(backLink)})).find(button => button.textContent === "Tilbake til konkurranser")?.textContent`,
    ),
    "Tilbake til konkurranser",
  )
  const editCompetition = `${competitionSection} > div:first-child button`
  await focus(editCompetition)
  assert.ok(await isFocused(editCompetition))
  await pressKey("Enter")
  await waitFor("the competition editor to open", () => evaluate('!!document.querySelector("dialog[open]")'))
  await pressKey("Tab")
  assert.ok(await isFocused("dialog[open] *"))
  await pressKey("Escape")
  await waitFor("the editor to restore focus", () => isFocused(editCompetition))
  await focus(backLink)
  await pressKey("Enter")
  await waitFor("the competition list with the create action", () => evaluate(`!!(${createButton})`))
  await waitFor("the competition list results to finish loading", () =>
    evaluate('document.querySelectorAll("main tbody a").length === 1'),
  )
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(search)}).getClientRects().length`), 1)
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(search)}).value`), competitionName)
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(sortHeader)}).ariaSort`), "descending")
  const visibleCompetitions = await evaluate<string[]>(
    'Array.from(document.querySelectorAll("main tbody a"), link => link.textContent.trim())',
  )
  assert.equal(visibleCompetitions.length, 1)
  assert.ok(visibleCompetitions.includes(activeCompetitionName))
  await waitFor("the competition list to restore focus", () => isFocused(findCompetition))
  const listUrl = await evaluate<string>("location.href")
  assert.equal(new URL(listUrl).searchParams.get("side"), null)
  assert.equal(new URL(listUrl).searchParams.get("sortering"), "name.desc")
  await assertRouteRetry({
    module: "CompetitionsRoute",
    url: listUrl,
    message: "feil på konkurransesiden",
    recovered: () =>
      evaluate(`document.querySelector(${JSON.stringify(search)})?.value === ${JSON.stringify(competitionName)} &&
        document.querySelector(${JSON.stringify(sortHeader)})?.ariaSort === "descending" &&
        !!document.querySelector(${JSON.stringify(findCompetition)})`),
  })
  await evaluate(`(() => {
    const input = document.querySelector(${JSON.stringify(search)})
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set
    setValue.call(input, "")
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })()`)
  await waitFor("the competition search to clear", () =>
    evaluate(`!new URL(location.href).searchParams.has("sok") &&
      !!Array.from(document.querySelectorAll('[role="tab"]')).find(tab => tab.textContent.trim() === "Arkiverte")`),
  )
  await evaluate(
    `Array.from(document.querySelectorAll('[role="tab"]')).find(tab => tab.textContent.trim() === "Arkiverte").click()`,
  )
  await waitFor("the archived competition tab", () =>
    evaluate(
      `Array.from(document.querySelectorAll('main a[data-competition-id]'))
        .some(link => link.dataset.competitionId === ${JSON.stringify(archivedCompetitionId)})`,
    ),
  )
  await evaluate(
    `Array.from(document.querySelectorAll('[role="tab"]')).find(tab => tab.textContent.trim() === "Aktive").click()`,
  )
  await assertWithinViewport('main input[type="search"], main > div > button[type="button"]')
  execFileSync("mariadb", [
    "--no-defaults",
    `--socket=${join(temp, "db.sock")}`,
    "--user=root",
    database,
    "-e",
    `INSERT IGNORE INTO organization_memberships (id, organization_id, user_id, role)
     SELECT UUID(), '00000000-0000-0000-0000-000000000002', id, 'ADMIN'
     FROM app_users WHERE email = 'arrangor01@bryggetest.example'`,
  ])
  await send("Page.reload")
  await waitFor("the masthead after adding a second organization", () =>
    evaluate(`!!document.querySelector('header button[aria-label="Engelsk"]')`),
  )
  const menuTrigger = "header summary"
  await focus('header button[aria-label="Engelsk"]')
  await pressKey("Tab")
  assert.ok(await isFocused(menuTrigger))
  await pressKey("Enter")
  await assertWithinViewport("header nav, header summary, header fieldset button")
  await pressKey("Tab")
  if (await evaluate(`!!document.querySelector("header nav select")`)) {
    assert.ok(await isFocused("header nav select"))
    await pressKey("Tab")
  }
  assert.ok(await isFocused("header nav a"))
  await pressKey("Escape")
  assert.ok(await isFocused(menuTrigger))
  assert.equal(await evaluate('document.querySelector("header details").open'), false)

  await pressKey("Enter")
  await evaluate(`document.querySelector('header nav a[href="/brukeradministrasjon"]').click()`)
  const roleFilter = "main thead button[aria-expanded]"
  await waitFor("the user table", () => evaluate(`!!document.querySelector(${JSON.stringify(roleFilter)})`))
  await focus("main thead th:has(button[aria-expanded]) button:not([aria-expanded])")
  await pressKey("Tab")
  assert.ok(await isFocused(roleFilter))
  await pressKey("Enter")
  await waitFor("the first role checkbox to receive focus", () => isFocused('main tbody input[type="checkbox"]'))
  await pressKey("Escape")
  assert.ok(await isFocused(roleFilter))
  assert.equal(
    await evaluate(`document.querySelector(${JSON.stringify(roleFilter)}).getAttribute("aria-expanded")`),
    "false",
  )

  const editUser = 'main tbody button[aria-label^="Rediger"]'
  await focus(editUser)
  await pressKey("Enter")
  await waitFor("the first name field to receive focus", () => isFocused('main input[name="profile.first_name"]'))
  const cancelUser = 'main form button[type="button"]'
  await evaluate(`Array.from(document.querySelectorAll(${JSON.stringify(cancelUser)}))
    .find(button => button.textContent.trim() === "Avbryt").focus()`)
  await pressKey("Enter")
  await waitFor("the user table to restore focus", () => isFocused(editUser))

  await focus(roleFilter)
  await pressKey("Enter")
  await evaluate(`Array.from(document.querySelectorAll("main tbody button"))
    .find(button => button.textContent.trim() === "Fjern alle valg").click()`)
  const hasRoleParam = (value: string) =>
    evaluate(`new URL(location.href).searchParams.get("roller") === ${JSON.stringify(value)}`)
  await waitFor("the empty role selection in the URL", () => hasRoleParam("ingen"))
  const judgeCheckbox = 'main tbody input[value="JUDGE"]'
  await evaluate(`document.querySelector(${JSON.stringify(judgeCheckbox)}).click()`)
  await waitFor("the judge filter in the URL", () => hasRoleParam("JUDGE"))
  await focus(search)
  await send("Input.insertText", { text: "Dommer 01" })
  const visibleUserNames = () =>
    evaluate<string[]>(
      'Array.from(document.querySelectorAll("main tbody:last-child td:first-child"), cell => cell.textContent)',
    )
  await waitFor("the role filter combined with server search", async () => (await visibleUserNames()).length === 1)
  assert.deepEqual(await visibleUserNames(), ["Dommer 01"])
  assert.equal(await evaluate("new URL(location.href).searchParams.get('sok')"), "Dommer 01")
  assert.equal(await evaluate("decodeURIComponent(location.search).includes('Dommer')"), true)

  await evaluate("history.back()")
  const judgeChecked = () => evaluate(`document.querySelector(${JSON.stringify(judgeCheckbox)})?.checked`)
  await waitFor(
    "Back to restore the empty role selection",
    async () => (await hasRoleParam("ingen")) && (await judgeChecked()) === false,
  )
  await evaluate("history.forward()")
  await waitFor(
    "Forward to restore the judge filter",
    async () => (await hasRoleParam("JUDGE")) && (await judgeChecked()),
  )
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(search)}).value`), "Dommer 01")

  await evaluate("window.__usersBeforeReload = true")
  await send("Page.reload")
  await waitFor("the user table to restore the role filter after reload", () =>
    evaluate(`!window.__usersBeforeReload &&
      document.querySelector(${JSON.stringify(roleFilter)})?.textContent.includes("(1/5)")`),
  )
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(search)}).value`), "Dommer 01")
  assert.deepEqual(await visibleUserNames(), ["Dommer 01"])

  await send("Page.navigate", { url: `${base}/brukeradministrasjon` })
  await waitFor("admin organization selector", () =>
    evaluate(`Array.from(document.querySelectorAll("main select option"))
      .some(option => option.textContent === "Bryggetest organisasjon 2")`),
  )
  await evaluate(`(() => {
    const select = document.querySelector("main select")
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(select, "00000000-0000-0000-0000-000000000002")
    select.dispatchEvent(new Event("change", { bubbles: true }))
  })()`)
  await waitFor("the second organization to become active in user administration", () =>
    evaluate(`document.querySelector("main select")?.value === "00000000-0000-0000-0000-000000000002"`),
  )
  await focus('main input[type="search"]')
  await send("Input.insertText", { text: "Dommer 01" })
  await waitFor("Dommer 01 in the second organization", () =>
    evaluate(`Array.from(document.querySelectorAll("main tbody tr"))
      .some(row => row.textContent.includes("dommer01@bryggetest.example"))`),
  )
  await evaluate(`Array.from(document.querySelectorAll('main tbody button[aria-label^="Rediger"]'))
    .find(button => button.getAttribute("aria-label").includes("dommer01@bryggetest.example")).click()`)
  await waitFor("the organization membership editor", () =>
    evaluate(`!!document.querySelector('main input[name="organizationMember"]')`),
  )
  await evaluate("document.querySelector('main input[name=\"organizationMember\"]').click()")
  await evaluate('document.querySelector(\'main input[name="roles"][value="JUDGE"]\').click()')
  assert.equal(await evaluate('document.querySelector(\'main input[name="roles"][value="JUDGE"]\').checked'), true)
  const qualification = 'main input[name="judgeQualifications"][value="NORBRYGG"]'
  await focus(qualification)
  if (await evaluate(`document.querySelector(${JSON.stringify(qualification)})?.checked`)) await pressKey("Space")
  await waitFor("NORBRYGG qualification to clear before reselecting", () =>
    evaluate(`!document.querySelector(${JSON.stringify(qualification)})?.checked`),
  )
  await pressKey("Space")
  await waitFor("NORBRYGG qualification to be selected", () =>
    evaluate(`document.querySelector(${JSON.stringify(qualification)})?.checked`),
  )
  for (const [field, value] of Object.entries({
    address: "Testgata 1",
    zip: "0123",
    city: "Oslo",
    phone: "91234567",
  })) {
    const input = `main input[name="profile.${field}"]`
    await focus(input)
    await evaluate(`document.querySelector(${JSON.stringify(input)}).select()`)
    await send("Input.insertText", { text: value })
  }
  await evaluate(`Array.from(document.querySelectorAll("main button"))
    .find(button => button.textContent.trim() === "Lagre endringer").click()`)
  await waitFor("JUDGE membership saved in the second organization", () =>
    evaluate(`fetch("/api/v1/admin/users", { cache: "no-store" }).then(response => response.json()).then(users => {
      const judge = users.find(user => user.profile.email === "dommer01@bryggetest.example")
      return judge?.organizations?.some(org => org.id === "00000000-0000-0000-0000-000000000001" && org.roles.includes("JUDGE")) &&
        judge?.organizations?.some(org => org.id === "00000000-0000-0000-0000-000000000002" && org.roles.includes("JUDGE"))
    })`),
  ).catch(async (error) => {
    const state = await evaluate(`Promise.all([
      fetch("/api/v1/admin/users", { cache: "no-store" }).then(async response => ({ status: response.status, user: (await response.json()).find(user => user.profile.email === "dommer01@bryggetest.example") })),
      fetch("/api/v1/admin/users/organizations/00000000-0000-0000-0000-000000000002/memberships", { cache: "no-store" }).then(async response => ({ status: response.status, body: await response.text() })),
      Promise.resolve({
        error: document.querySelector('main [role="alert"]')?.innerText,
        busy: document.querySelector("main form")?.getAttribute("aria-busy"),
        selectedQualifications: Array.from(document.querySelectorAll('input[name="judgeQualifications"]:checked'), input => input.value),
        selectedRoles: Array.from(document.querySelectorAll('input[name="roles"]:checked'), input => input.value),
      })
    ])`)
    throw new Error(JSON.stringify(state), { cause: error })
  })
  console.log("Adminflyt: JUDGE i begge organisasjoner bekreftet")

  assert.equal(await logout(), 204)
  assert.ok(
    process.env.E2E_MASTER_EMAIL && process.env.E2E_MASTER_PASSWORD,
    "The E2E master credentials must be provided",
  )
  await signIn(process.env.E2E_MASTER_EMAIL, process.env.E2E_MASTER_PASSWORD)
  await waitFor("the E2E user to have the MASTER role", () =>
    evaluate<import("../src/api/generated/types.gen").StyleVersionSummary[]>(
      `fetch("/api/v1/auth/me").then(response => response.json()).then(({ roles }) => roles.includes("MASTER"))`,
    ),
  )
  await send("Page.navigate", { url: `${base}/organisasjoner` })
  await waitFor("the MASTER organization administration page", () =>
    evaluate(`document.querySelector("main h1")?.textContent === "Organisasjonsadministrasjon" &&
      !!document.querySelector('main input')`),
  )
  const organizationName = `Bryggetest MASTER CRUD ${randomUUID()}`
  await focus("main form input")
  await send("Input.insertText", { text: organizationName })
  await evaluate(`(() => {
    const input = document.querySelectorAll("main form input")[1]
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set
    setter.call(input, "912345679")
    input.dispatchEvent(new Event("input", { bubbles: true }))
    input.dispatchEvent(new Event("change", { bubbles: true }))
  })()`)
  await send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Enter",
    code: "Enter",
    windowsVirtualKeyCode: 13,
    text: "\r",
  })
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 })
  await waitFor("MASTER to create an organization", () =>
    evaluate(
      `Array.from(document.querySelectorAll("main li input")).some(input => input.value === ${JSON.stringify(organizationName)})`,
    ),
  ).catch(async (error) => {
    const state = await evaluate(`Promise.all([
      fetch("/api/v1/admin/organizations", { cache: "no-store" }).then(async response => ({ status: response.status, body: await response.text() })),
      Promise.resolve({ body: document.body.innerText.slice(0, 500), value: document.querySelector("main form input")?.value })
    ])`)
    throw new Error(JSON.stringify(state), { cause: error })
  })
  const organizationRow = `Array.from(document.querySelectorAll("main li")).find(row => row.querySelector("input")?.value === ${JSON.stringify(organizationName)})`
  await evaluate(`(() => {
    const row = ${organizationRow}
    const input = row.querySelector("input")
    input.focus()
    input.select()
  })()`)
  await send("Input.insertText", { text: `${organizationName} endret` })
  await waitFor("the new organization name to appear in its editor", () =>
    evaluate(
      `Array.from(document.querySelectorAll("main li input")).some(input => input.value === ${JSON.stringify(`${organizationName} endret`)})`,
    ),
  )
  const updatedOrganizationRow = `Array.from(document.querySelectorAll("main li")).find(row => row.querySelector("input")?.value === ${JSON.stringify(`${organizationName} endret`)})`
  await evaluate(`Array.from(${updatedOrganizationRow}.querySelectorAll("button"))
    .find(button => button.textContent.trim() === "Lagre endringer").click()`)
  await waitFor("MASTER to save the organization update", () =>
    evaluate(`document.querySelector("main output.notice")?.textContent === "Organisasjonen er oppdatert."`),
  )
  await evaluate(`Array.from(${updatedOrganizationRow}.querySelectorAll("button"))
    .find(button => button.textContent.trim() === "Slett").click()`)
  await waitFor("MASTER to delete an organization", () =>
    evaluate(`document.querySelector("main output.notice")?.textContent === "Organisasjonen er slettet." &&
      !Array.from(document.querySelectorAll("main li input")).some(input => input.value === ${JSON.stringify(`${organizationName} endret`)})`),
  ).catch(async (error) => {
    const state = await evaluate(`Promise.all([
      fetch("/api/v1/admin/organizations", { cache: "no-store" }).then(async response => ({ status: response.status, body: await response.text() })),
      Promise.resolve({ body: document.body.innerText.slice(0, 500) })
    ])`)
    throw new Error(JSON.stringify(state), { cause: error })
  })
  console.log("Masterflyt: CRUD for organisasjoner bekreftet")

  const styleKey = execFileSync(
    "mariadb",
    [
      "--no-defaults",
      `--socket=${join(temp, "db.sock")}`,
      "--user=root",
      "--batch",
      "--skip-column-names",
      database,
      "-e",
      `SELECT v.guideline_id, v.id, CONCAT(c.category_number, '-', b.style_code)
         FROM beer_entries e
                JOIN beer_styles b ON b.id = e.style_id
                JOIN style_categories c ON c.id = b.category_id
                JOIN style_guideline_versions v ON v.id = b.version_id
         WHERE e.competition_id = '${competitionId}'
         ORDER BY e.id
         LIMIT 1`,
    ],
    { encoding: "utf8" },
  )
    .trim()
    .split("\t")
  const styleUrl = new URL("/typedefinisjoner", base)
  styleUrl.search = new URLSearchParams({ samling: styleKey[0], versjon: styleKey[1], stil: styleKey[2] }).toString()
  await assertRouteRetry({
    module: "StyleGuidelinesRoute",
    url: styleUrl.href,
    message: "feil på siden for stilguider",
    recovered: () => evaluate('!!document.querySelector("#style-details")'),
  })

  const guidelineApi = `/api/v1/style-guidelines/${styleKey[0]}`
  const customEntryField = {
    id: "11919671-4459-45b8-8178-9052727c0d2e",
    label: "Tilpasset påmeldingsfelt",
    type: "TEXT",
    required: true,
  }
  assert.equal(
    await evaluate(`(async () => {
      const csrf = await fetch("/api/v1/auth/csrf").then(response => response.json())
      const response = await fetch(${JSON.stringify(guidelineApi + "/versions")}, {
        method: "POST",
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: JSON.stringify({
          label: "2098-01-01",
          categories: [{ number: 1, name: "Lys lager", styles: [{
            code: "A", name: "Internasjonal lager", notes: "Notat fra kilden",
            vitals: { ogMin: 1044, ogMax: 1050 },
            entryFields: [${JSON.stringify(customEntryField)}],
          }] }],
        }),
      })
      return response.status
    })()`),
    201,
  )

  const submitStyleFile = async (contents: string) => {
    await evaluate(`(() => {
      const input = document.querySelector('dialog[open] input[type="file"]')
      const transfer = new DataTransfer()
      transfer.items.add(new File([${JSON.stringify(contents)}], "styles.xml", { type: "application/xml" }))
      input.files = transfer.files
      input.dispatchEvent(new Event("change", { bubbles: true }))
      input.form.requestSubmit()
    })()`)
  }
  const clickButton = (scope: string, text: string) =>
    evaluate(`Array.from(document.querySelectorAll(${JSON.stringify(scope + " button")}))
      .find(button => button.textContent.trim() === ${JSON.stringify(text)}).click()`)
  await clickButton("main", "Importer versjon")
  await waitFor("the style import dialog", () => evaluate('!!document.querySelector("dialog[open]")'))
  await submitStyleFile("<unrecognized/>")
  await waitFor("the unrecognized file to be rejected", () =>
    evaluate(`document.querySelector('dialog[open] [role="alert"]')?.textContent.includes("Filen ble avvist")`),
  )
  const stylesToImport = `<styles xmlns="https://norbrygg.no/typedefinisjoner">
    <version>2099-01-01</version>
    <type><type_number>1</type_number><type_name>Importtest</type_name>
      <style><name>Importert teststil</name><style_letter>A</style_letter><notes>Notat fra testfilen</notes>
        <vitals><og_min>1044</og_min><og_max>1055</og_max></vitals>
      </style>
      <style><name>Andre teststil</name><style_letter>B</style_letter></style>
    </type>
    <type><type_number>2</type_number><type_name>Andre testkategori</type_name>
      <style><name>Tredje teststil</name><style_letter>A</style_letter></style>
    </type>
  </styles>`
  await submitStyleFile(stylesToImport)
  await waitFor("the style import preview", () => evaluate(`!!document.querySelector("dialog[open] dl")`))
  assert.deepEqual(
    await evaluate('Array.from(document.querySelectorAll("dialog[open] dl dd"), element => element.textContent)'),
    ["Norbrygg XML", "2099-01-01", "2099-01-01", "2", "3"],
  )
  const guidelineVersions = (): Promise<import("../src/api/generated/types.gen").StyleVersionSummary[]> =>
    evaluate(
      `fetch(${JSON.stringify(guidelineApi)}).then(response => response.json()).then(guideline => guideline.versions)`,
    )
  assert.equal(
    (await guidelineVersions()).some((version) => version.label === "2099-01-01"),
    false,
  )
  const expandPreview = (title: string, scope = "dialog[open]") =>
    waitFor(`the preview block ${title}`, () =>
      evaluate(`(() => {
        const summary = Array.from(document.querySelectorAll(${JSON.stringify(scope + " summary")}))
          .find(element => element.textContent.includes(${JSON.stringify(title)}))
        if (!summary) return false
        summary.click()
        return true
      })()`),
    )
  await expandPreview("Kategorier og stiler")
  await expandPreview("1. Importtest (2)")
  await expandPreview("Importert teststil")
  await waitFor("the imported style description", () =>
    evaluate(`document.querySelector("dialog[open]").textContent.includes("Notat fra testfilen") &&
      document.querySelector("dialog[open]").textContent.includes("Tilpasset påmeldingsfelt")`),
  )
  await expandPreview("Vis endringer fra forrige versjon")
  await expandPreview("1. Importtest · Endret")
  await expandPreview("1A · Internasjonal lager · Fjernet")
  await expandPreview("1A · Importert teststil · Lagt til")
  const markedChanges = await evaluate<string[]>(
    `Array.from(document.querySelectorAll("dialog[open] mark"), mark => mark.textContent)`,
  )
  for (const change of ["kilden", "testfilen", "1050", "1055"]) assert.ok(markedChanges.includes(change))
  await clickButton("dialog[open]", "Bekreft og lagre")
  await waitFor("the imported version and its style", () =>
    evaluate(`!document.querySelector("dialog[open]") &&
      document.querySelector("main").textContent.includes("Versjonen er importert.") &&
      document.querySelector("main").textContent.includes("Importert teststil")`),
  )
  const importedVersionId = await evaluate<string | null>('new URLSearchParams(location.search).get("versjon")')
  assert.ok(importedVersionId)
  const importedVersion = await evaluate<import("../src/api/generated/types.gen").StyleVersionDetails>(
    `fetch(${JSON.stringify(guidelineApi + "/versions/" + importedVersionId)}).then(response => response.json())`,
  )
  assert.deepEqual(importedVersion.categories[0].styles[0].entryFields, [customEntryField])
  assert.deepEqual(importedVersion.categories[0].styles[1].entryFields, [])
  assert.equal((await guidelineVersions()).find((version) => version.isDefault)?.id, importedVersionId)

  await clickButton("main", "Importer versjon")
  await waitFor("the second style import dialog", () => evaluate('!!document.querySelector("dialog[open]")'))
  await submitStyleFile(stylesToImport)
  await waitFor("the duplicate version warning and disabled confirmation", () =>
    evaluate(`document.querySelector('dialog[open] [role="alert"]')?.textContent.includes("Versjonsnavnet finnes allerede") &&
      Array.from(document.querySelectorAll("dialog[open] button")).some(button =>
        button.textContent.trim() === "Bekreft og lagre" && button.disabled)`),
  )
  await clickButton("dialog[open]", "Endre importvalg")
  const versionLabel = 'dialog[open] input[name="label"]'
  await waitFor("the import options to reopen", () =>
    evaluate(`!!document.querySelector(${JSON.stringify(versionLabel)})`),
  )
  await focus(versionLabel)
  await send("Input.insertText", { text: "2099-01-02" })
  await clickButton("dialog[open]", "Forhåndsvisning")
  await waitFor("confirmation to be enabled for the new name", () =>
    evaluate(`Array.from(document.querySelectorAll("dialog[open] button")).some(button =>
      button.textContent.trim() === "Bekreft og lagre" && !button.disabled)`),
  )
  await clickButton("dialog[open]", "Avbryt")
  await clickButton("main", "Opprett versjon")
  await waitFor("the create version form", () => evaluate(`!!document.querySelector(${JSON.stringify(versionLabel)})`))
  await focus(versionLabel)
  await send("Input.insertText", { text: "2099-01-02" })
  await clickButton("dialog[open]", "Lagre")
  await waitFor(
    "the manually created version to become the default",
    async () => (await guidelineVersions()).find((version) => version.isDefault)?.label === "2099-01-02",
  )

  await expandPreview("Sammenlign versjoner", "main")
  const chooseComparisonVersion = (label: string, versionId: string) =>
    waitFor(`the comparison selector for ${label}`, () =>
      evaluate(`(() => {
        const field = Array.from(document.querySelectorAll("main details label"))
          .find(element => element.firstChild.textContent.trim() === ${JSON.stringify(label)})?.querySelector("select")
        if (!field || !Array.from(field.options).some(option => option.value === ${JSON.stringify(versionId)})) return false
        field.value = ${JSON.stringify(versionId)}
        field.dispatchEvent(new Event("change", { bubbles: true }))
        return true
      })()`),
    )
  const manualVersion = (await guidelineVersions()).find((version) => version.label === "2099-01-02")
  assert.ok(manualVersion)
  const manualVersionId = manualVersion.id
  await chooseComparisonVersion("Fra versjon", manualVersionId)
  await chooseComparisonVersion("Til versjon", importedVersionId)
  await expandPreview("1. Importtest · Lagt til", "main")
  await expandPreview("Importert teststil · Lagt til", "main")
  await clickButton("main", "Bytt om versjonene")
  await expandPreview("1. Importtest · Fjernet", "main")
  await chooseComparisonVersion("Fra versjon", styleKey[1])
  await chooseComparisonVersion("Til versjon", importedVersionId)
  await expandPreview("1. Importtest · Endret", "main")
  await expandPreview("1A · Internasjonal lager · Fjernet", "main")
  await expandPreview("1A · Importert teststil · Lagt til", "main")
  await send("Emulation.setDeviceMetricsOverride", { width: 1024, height: 768, deviceScaleFactor: 1, mobile: false })
  assert.ok(
    await evaluate(`(() => {
    const before = Array.from(document.querySelectorAll("main h4"))
      .find(heading => heading.textContent.includes("Fra versjon · Internasjonal lager"))
    const columns = Array.from(before.closest("section").parentElement.children, column => column.getBoundingClientRect())
    return columns.length === 2 && columns[0].top === columns[1].top && columns[0].right < columns[1].left
  })()`),
  )
  await send("Emulation.setDeviceMetricsOverride", { width: 320, height: 568, deviceScaleFactor: 2, mobile: true })

  const comparisonUrl = new URL(await evaluate<string>("location.href"))
  assert.equal(comparisonUrl.searchParams.get("samling"), styleKey[0])
  assert.equal(comparisonUrl.searchParams.get("fra"), styleKey[1])
  assert.equal(comparisonUrl.searchParams.get("til"), importedVersionId)
  await evaluate("window.__comparisonBeforeReload = true")
  await send("Page.reload")
  await waitFor("the comparison to reopen with both saved URL selections", () =>
    evaluate(`!window.__comparisonBeforeReload &&
      Array.from(document.querySelectorAll("main details[open] select"))
        .map(select => select.value).join(",") === ${JSON.stringify([styleKey[1], importedVersionId].join(","))}`),
  )
  assert.equal(await evaluate("location.href"), comparisonUrl.href)

  const originalImportedApi = guidelineApi + "/versions/" + importedVersionId
  assert.equal((await guidelineVersions()).find((version) => version.id === importedVersionId)?.hasOriginalSource, true)
  assert.equal((await guidelineVersions()).find((version) => version.id === manualVersionId)?.hasOriginalSource, false)
  assert.deepEqual(
    await evaluate(`(async () => {
      const csrf = await fetch("/api/v1/auth/csrf").then(response => response.json())
      const headers = { "Content-Type": "application/json", [csrf.headerName]: csrf.token }
      const url = ${JSON.stringify(originalImportedApi)}
      const version = await fetch(url).then(response => response.json())
      const style = version.categories[0].styles[0]
      style.notes = "Manuell beskrivelse"
      style.profile = { flavor: "Manuelt smaksnotat" }
      style.vitals.ogMax = 1058
      const updated = await fetch(url, {
        method: "PUT", headers, body: JSON.stringify({ label: version.label, categories: version.categories }),
      })
      const selected = await fetch(url + "/default", { method: "PUT", headers })
      return [updated.status, selected.status]
    })()`),
    [200, 204],
  )
  assert.match(importedVersionId, /^[0-9a-f-]{36}$/)
  execFileSync("mariadb", [
    "--no-defaults",
    `--socket=${join(temp, "db.sock")}`,
    "--user=root",
    database,
    "-e",
    `UPDATE style_version_sources
     SET original_file = FALSE
     WHERE version_id = '${importedVersionId}'`,
  ])
  const readOriginalVersion = () =>
    evaluate(`fetch(${JSON.stringify(originalImportedApi)}).then(async response =>
    ({ etag: response.headers.get("ETag"), body: await response.json() }))`)
  const beforeSourceUpload = await readOriginalVersion()
  const sourcePage = new URL(styleUrl)
  sourcePage.search = new URLSearchParams({ samling: styleKey[0], versjon: importedVersionId }).toString()
  await send("Page.navigate", { url: sourcePage.href })
  await waitFor("the original source upload action", () =>
    evaluate(
      `Array.from(document.querySelectorAll("main button")).some(button => button.textContent.trim() === "Last opp originalfil")`,
    ),
  )
  await clickButton("main", "Last opp originalfil")
  await waitFor("the original source dialog", () =>
    evaluate('!!document.querySelector("dialog[open] input[type=file]")'),
  )
  await submitStyleFile(
    stylesToImport.replace("<type_number>1", "<type_number>81").replace("<type_number>2", "<type_number>82"),
  )
  await waitFor("the file with no matching styles to be rejected", () =>
    evaluate(
      `document.querySelector('dialog[open] [role="alert"]')?.textContent.includes("ingen stiler som kan matches")`,
    ),
  )
  await submitStyleFile(stylesToImport)
  await waitFor("the source to be saved without replacing the version", () =>
    evaluate(
      `!document.querySelector("dialog[open]") && document.querySelector("main").textContent.includes("Originalfilen er lagret som kildegrunnlag.")`,
    ),
  )
  assert.deepEqual(await readOriginalVersion(), beforeSourceUpload)
  assert.equal((await guidelineVersions()).find((version) => version.isDefault)?.id, importedVersionId)
  assert.equal((await guidelineVersions()).find((version) => version.id === importedVersionId)?.hasOriginalSource, true)
  await waitFor("the upload action to be hidden once an original is saved", () =>
    evaluate(
      `!Array.from(document.querySelectorAll("main button")).some(button => button.textContent.trim() === "Last opp originalfil")`,
    ),
  )
  assert.equal(
    await evaluate(`(async () => {
      const csrf = await fetch("/api/v1/auth/csrf").then(response => response.json())
      const body = new FormData()
      body.set("file", new File([${JSON.stringify(stylesToImport)}], "styles.xml", { type: "application/xml" }))
      return (await fetch(${JSON.stringify(originalImportedApi + "/source")}, {
        method: "PUT", headers: { [csrf.headerName]: csrf.token }, body,
      })).status
    })()`),
    409,
  )

  const revisedStyles = stylesToImport
    .replace("2099-01-01", "2099-01-03")
    .replace("Notat fra testfilen", "Ny beskrivelse fra kilden")
    .replace("1055", "1060")
  assert.equal(
    await evaluate(`(async () => {
      const csrf = await fetch("/api/v1/auth/csrf").then(response => response.json())
      const body = new FormData()
      body.set("file", new File([${JSON.stringify(revisedStyles)}], "styles.xml", { type: "application/xml" }))
      return (await fetch(${JSON.stringify(guidelineApi + "/versions/import")}, {
        method: "POST", headers: { [csrf.headerName]: csrf.token }, body,
      })).status
    })()`),
    422,
  )
  await clickButton("main", "Importer versjon")
  await waitFor("the import dialog for the revised file", () =>
    evaluate('!!document.querySelector("dialog[open] input[type=file]")'),
  )
  await submitStyleFile(revisedStyles)
  const confirmationEnabled = () =>
    evaluate(`Array.from(document.querySelectorAll("dialog[open] button"))
    .some(button => button.textContent.trim() === "Bekreft og lagre" && !button.disabled)`)
  await waitFor("both import conflicts", () =>
    evaluate('document.querySelectorAll("dialog[open] input[type=radio]").length === 4'),
  )
  assert.equal(await confirmationEnabled(), false)
  await evaluate('document.querySelector(\'dialog[open] input[name="import-1:A:notes"][value="LOCAL"]\').click()')
  assert.equal(await confirmationEnabled(), false)
  await evaluate('document.querySelector(\'dialog[open] input[name="import-1:A:og"][value="IMPORT"]\').click()')
  await waitFor("confirmation after choosing both conflict values", confirmationEnabled)
  await clickButton("dialog[open]", "Bekreft og lagre")
  await waitFor(
    "the revised import to become default",
    async () => (await guidelineVersions()).find((version) => version.isDefault)?.label === "2099-01-03",
  )
  const revisedVersionSummary = (await guidelineVersions()).find((version) => version.label === "2099-01-03")
  assert.ok(revisedVersionSummary)
  const revisedVersionId = revisedVersionSummary.id
  const revisedVersion = await evaluate<
    import("../src/api/generated/types.gen").StyleVersionDetails
  >(`fetch(${JSON.stringify(guidelineApi + "/versions/" + revisedVersionId)})
    .then(response => response.json())`)
  const revisedStyle = revisedVersion.categories[0].styles[0]
  assert.equal(revisedStyle.notes, "Manuell beskrivelse")
  assert.ok(revisedStyle.vitals)
  assert.ok(revisedStyle.profile)
  assert.equal(revisedStyle.vitals.ogMax, 1060)
  assert.equal(revisedStyle.profile.flavor, "Manuelt smaksnotat")

  const adminUrl = new URL("/brukeradministrasjon?roller=BREWER%2CJUDGE&sortering=displayName.desc&side=2", base)
  await assertRouteRetry({
    module: "AdminUsersRoute",
    url: adminUrl.href,
    message: "feil i brukeradministrasjonen",
    recovered: () => evaluate(`!!document.querySelector(${JSON.stringify(roleFilter)})`),
  })
  assert.deepEqual(
    await visibleUserNames(),
    Array.from({ length: 8 }, (_, index) => `Brygger 0${8 - index}`),
  )

  await send("Emulation.setDeviceMetricsOverride", { width: 1024, height: 768, deviceScaleFactor: 1, mobile: false })
  await waitFor("the desktop header menu to receive focus", () =>
    evaluate(`(() => {
      const trigger = document.querySelector(${JSON.stringify(menuTrigger)})
      if (!trigger || trigger.getClientRects().length === 0) return false
      trigger.focus()
      return document.activeElement === trigger
    })()`),
  )
  await pressKey("Enter")
  await evaluate('document.querySelector("header nav button").click()')
  await waitFor("the organiser to sign out", () =>
    evaluate(`!!document.querySelector('header nav a[href="/innlogging"]')`),
  )
  await signIn("brygger01@bryggetest.example")

  const styleWriteStatuses = await evaluate(`(async () => {
    const csrf = await fetch("/api/v1/auth/csrf").then(response => response.json())
    const headers = { [csrf.headerName]: csrf.token }
    const guideline = ${JSON.stringify(guidelineApi)}
    const version = guideline + "/versions/" + ${JSON.stringify(importedVersionId)}
    const file = new FormData()
    file.set("file", new File(["<styles/>"], "styles.xml"))
    const calls = [
      ["POST", "/api/v1/style-guidelines"],
      ["PUT", guideline],
      ["DELETE", guideline],
      ["POST", guideline + "/versions"],
      ["PUT", version],
      ["DELETE", version],
      ["POST", guideline + "/versions/import-preview", file],
      ["POST", guideline + "/versions/import", file],
      ["PUT", version + "/source", file],
    ]
    return Promise.all(calls.map(([method, url, body]) => fetch(url, { method, headers, body })
      .then(response => response.status)))
  })()`)
  assert.deepEqual(styleWriteStatuses, Array(9).fill(403))

  await send("Emulation.setDeviceMetricsOverride", { width: 1024, height: 768, deviceScaleFactor: 1, mobile: false })
  const visitForbiddenPage = async () => {
    await send("Page.navigate", { url: base + "/brukeradministrasjon" })
    await waitFor("the forbidden page with its menu", () =>
      evaluate(`location.pathname === "/brukeradministrasjon" &&
        document.querySelector("main h1")?.textContent === "403 – Ingen tilgang" &&
        !!document.querySelector("header details summary")`),
    )
    assert.equal(await evaluate(`!!document.querySelector('header nav a[href="/brukeradministrasjon"]')`), false)
  }
  await visitForbiddenPage()
  await menuNavigate("/min-konto")
  await waitFor("the account page from the forbidden page's menu", () =>
    evaluate('location.pathname === "/min-konto" && !!document.querySelector("main h1")'),
  )
  await visitForbiddenPage()
  await focus(homeLink)
  await pressKey("Enter")
  await waitFor("the signed-in home route from the forbidden page", () =>
    evaluate('location.pathname === "/konkurranser" && !!document.querySelector("main input[type=search]")'),
  )

  await waitFor("the signed-in menu", () => evaluate(`!!document.querySelector('header nav a[href="/min-konto"]')`))
  assert.ok(
    await evaluate(`(() => {
    const menu = document.querySelector("header details")
    const language = document.querySelector('header button[aria-label="Norsk"]')
    return !menu.open && language.getClientRects().length > 0
  })()`),
  )
  const menuIcons = () =>
    evaluate(`Array.from(document.querySelectorAll("header details summary > span"), icon =>
      getComputedStyle(icon).display !== "none"
    )`)
  assert.deepEqual(await menuIcons(), [true, false])
  await evaluate('document.querySelector("header details summary").click()')
  assert.equal(await evaluate('document.querySelector("header details").open'), true)
  assert.deepEqual(await menuIcons(), [false, true])
  await evaluate('document.querySelector("main").click()')
  assert.equal(await evaluate('document.querySelector("header details").open'), false)
  assert.deepEqual(await menuIcons(), [true, false])
  await evaluate('document.querySelector("header details summary").click()')
  await evaluate(`document.querySelector('header nav a[href="/min-konto"]').click()`)
  await waitFor("the account page with the menu closed", () =>
    evaluate('location.pathname === "/min-konto" && !document.querySelector("header details").open'),
  )

  const entriesEndpoint = `/api/v1/competitions/${competitionId}/entries`
  const currentOwnEntries = new Set(
    await evaluate<string[]>(`fetch(${JSON.stringify(entriesEndpoint)}).then(async response =>
    (await response.json()).map(({ id }) => id)
  )`),
  )
  assert.equal(currentOwnEntries.size, 1)
  const archivedEntriesEndpoint = `/api/v1/competitions/${archivedCompetitionId}/entries`
  const ownEntries = new Set<string>(
    await evaluate<string[]>(`fetch(${JSON.stringify(archivedEntriesEndpoint)}).then(async response =>
    (await response.json()).map(({ id }) => id)
  )`),
  )
  assert.equal(ownEntries.size, 3)

  const downloads: { file: string; roundId: string }[] = []
  // Exercise the existing panel-managed judging setup as a judge and brewer.
  // Assignment data is seeded by the Bryggetest SQL scripts; the review itself
  // is submitted through the same API used by the judge UI.
  const scenarioRoundId = randomUUID()
  const scenarioEntryId = execFileSync(
    "mariadb",
    [
      "--no-defaults",
      `--socket=${join(temp, "db.sock")}`,
      "--user=root",
      "--batch",
      "--skip-column-names",
      database,
      "-e",
      `SELECT e.id
             FROM beer_entries e
             WHERE e.competition_id = '${competitionId}'
               AND e.brewer_id = 'e1000000-0000-4000-8000-000000000001'
               AND e.disqualification_comment IS NULL
             ORDER BY e.id LIMIT 1`,
    ],
    { encoding: "utf8" },
  ).trim()
  execFileSync("mariadb", [
    "--no-defaults",
    `--socket=${join(temp, "db.sock")}`,
    "--user=root",
    database,
    "-e",
    `UPDATE competitions SET status = 'JUDGING' WHERE id = '${competitionId}';
     INSERT INTO competition_judge_numbers (competition_id, judge_id, judge_number)
     SELECT '${competitionId}', judge_id, judge_number FROM competition_judge_numbers
     WHERE competition_id = '${archivedCompetitionId}';
     SET @panel_id = (
       SELECT p.id FROM judging_sites s JOIN judging_panels p ON p.site_id = s.id
       WHERE s.competition_id = '${competitionId}' AND p.name LIKE 'Panel Nord%'
         AND s.category_number = (
           SELECT c.category_number FROM beer_entries e
           JOIN beer_styles b ON b.id = e.style_id
           JOIN style_categories c ON c.id = b.category_id WHERE e.id = '${scenarioEntryId}'
         )
       LIMIT 1
     );
     INSERT INTO judging_rounds (id, competition_id, site_id, stage, name, panel_id, panel_managed)
     SELECT '${scenarioRoundId}', s.competition_id, s.id, 'PRELIMINARY', 'Bryggetest E2E åpen flight', p.id, TRUE
     FROM judging_sites s JOIN judging_panels p ON p.id = @panel_id
     WHERE s.competition_id = '${competitionId}'
       AND s.category_number = (
         SELECT c.category_number FROM beer_entries e
         JOIN beer_styles b ON b.id = e.style_id
         JOIN style_categories c ON c.id = b.category_id WHERE e.id = '${scenarioEntryId}'
       );
     INSERT INTO judging_round_panel_members (round_id, judge_id, member_position)
     SELECT '${scenarioRoundId}', judge_id, member_position FROM judging_panel_members
     WHERE panel_id = @panel_id;
     INSERT INTO judging_round_entries (competition_id, round_id, entry_id)
     VALUES ('${competitionId}', '${scenarioRoundId}', '${scenarioEntryId}');
     INSERT INTO judging_assignments (id, round_id, entry_id, judge_id)
     SELECT UUID(), '${scenarioRoundId}', '${scenarioEntryId}', judge_id FROM judging_panel_members
     WHERE panel_id = @panel_id;
     INSERT INTO organization_memberships (id, organization_id, user_id, role)
     VALUES (UUID(), '00000000-0000-0000-0000-000000000001', 'e1000000-0000-4000-8000-000000000001', 'JUDGE');
     INSERT INTO judging_assignments (id, round_id, entry_id, judge_id)
     VALUES (UUID(), '${scenarioRoundId}', '${scenarioEntryId}', 'e1000000-0000-4000-8000-000000000001')`,
  ])
  const assignedPairs = execFileSync(
    "mariadb",
    [
      "--no-defaults",
      `--socket=${join(temp, "db.sock")}`,
      "--user=root",
      "--batch",
      "--skip-column-names",
      database,
      "-e",
      `SELECT a.judge_id, a.id FROM judging_assignments a
             JOIN judging_rounds r ON r.id = a.round_id
             JOIN judging_sites s ON s.id = r.site_id
             WHERE s.competition_id = '${competitionId}' AND r.id = '${scenarioRoundId}'
             ORDER BY a.judge_id, a.id`,
    ],
    { encoding: "utf8" },
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"))
  const targetJudge = "e1000000-0000-4000-8000-000000000011"
  const ownPair = assignedPairs.find(([judgeId]) => judgeId === targetJudge)
  const otherPair = assignedPairs.find(([judgeId]) => judgeId !== targetJudge)
  const selfPair = assignedPairs.find(([judgeId]) => judgeId === "e1000000-0000-4000-8000-000000000001")
  assert.ok(ownPair && otherPair && selfPair)
  const ownAssignmentId = ownPair[1]
  const otherAssignmentId = otherPair[1]
  const selfAssignmentId = selfPair[1]

  await logout()
  await signIn("dommer01@bryggetest.example")
  const assignmentsResponse = await evaluate<{
    status: number
    body: { id: string }[]
  }>(`fetch('/api/v1/competitions/${competitionId}/judge-assignments').then(async response => ({
    status: response.status,
    body: await response.json(),
  }))`)
  assert.equal(assignmentsResponse.status, 200, JSON.stringify(assignmentsResponse.body))
  const myAssignments: { id: string }[] = assignmentsResponse.body
  const myAssignmentIds = myAssignments.map(({ id }) => id)
  assert.ok(myAssignmentIds.length > 0, "assigned judge should see panel assignments")
  assert.ok(myAssignmentIds.includes(ownAssignmentId), "judge should see the open panel assignment")
  assert.equal(
    await evaluate(`(async () => {
      const csrf = await fetch('/api/v1/auth/csrf').then(response => response.json())
      return fetch('/api/v1/competitions/${competitionId}/judge-assignments/${otherAssignmentId}', {
        method: 'PUT', headers: { 'Content-Type': 'application/json', [csrf.headerName]: csrf.token },
        body: JSON.stringify({ score: 31, feedback: 'Uautorisert' }),
      }).then(response => response.status)
    })()`),
    404,
    "judge must not write another judge's assignment",
  )
  const reviewStatus = await evaluate<{ status: number; body: string }>(`(async () => {
    const csrf = await fetch('/api/v1/auth/csrf').then(response => response.json())
    return fetch('/api/v1/competitions/${competitionId}/judge-assignments/${ownAssignmentId}', {
      method: 'PUT', headers: { 'Content-Type': 'application/json', [csrf.headerName]: csrf.token },
      body: JSON.stringify({
        feedback: 'Bryggetest E2E vurdering',
        sheet: {
          qualification: 'NORBRYGG', container: 'GLASS_BOTTLE', fill: 'NORMAL',
          aroma: { score: 15, description: 'Ren aroma' },
          appearance: { score: 5, description: 'Godt utseende' },
          color: 'GOLD', clarity: 'CLEAR', particles: false,
          flavor: { score: 25, description: 'God smak' },
          mouthfeel: { score: 5, description: 'God munnfølelse' },
          body: 'MEDIUM', carbonation: 'MEDIUM',
        },
      }),
    }).then(async response => ({ status: response.status, body: await response.text() }))
  })()`)
  assert.equal(reviewStatus.status, 200, `assigned judge should be able to submit a review: ${reviewStatus.body}`)
  assert.equal(
    await evaluate(`fetch('/api/v1/competitions/${competitionId}/judging').then(response => response.status)`),
    403,
    "judge must not access organizer judging workspace",
  )
  assert.equal(await logout(), 204)
  await signIn("brygger01@bryggetest.example")
  const selfAssignments = await evaluate<{ id: string }[]>(
    `fetch('/api/v1/competitions/${competitionId}/judge-assignments').then(response => response.json())`,
  )
  assert.ok(
    !selfAssignments.some(({ id }) => id === selfAssignmentId),
    "judge must not see an assignment for their own entry",
  )
  assert.equal(
    await evaluate(`(async () => {
      const csrf = await fetch('/api/v1/auth/csrf').then(response => response.json())
      return fetch('/api/v1/competitions/${competitionId}/judge-assignments/${selfAssignmentId}', {
        method: 'PUT', headers: { 'Content-Type': 'application/json', [csrf.headerName]: csrf.token },
        body: JSON.stringify({ feedback: 'Egen påmelding', sheet: {
          qualification: 'NORBRYGG', container: 'GLASS_BOTTLE', fill: 'NORMAL',
          aroma: { score: 15, description: 'Aroma' }, appearance: { score: 5, description: 'Utseende' },
          color: 'GOLD', clarity: 'CLEAR', particles: false, flavor: { score: 25, description: 'Smak' },
          mouthfeel: { score: 5, description: 'Munnfølelse' }, body: 'MEDIUM', carbonation: 'MEDIUM',
        } }),
      }).then(response => response.status)
    })()`),
    409,
    "judge must not submit a review for their own entry",
  )
  execFileSync("mariadb", [
    "--no-defaults",
    `--socket=${join(temp, "db.sock")}`,
    "--user=root",
    database,
    "-e",
    `UPDATE judging_rounds SET closed = TRUE WHERE id = '${scenarioRoundId}'`,
  ])
  assert.equal(await logout(), 204)
  await signIn("brygger02@bryggetest.example")
  assert.equal(
    await evaluate(`fetch('/api/v1/competitions/${competitionId}/judging').then(response => response.status)`),
    403,
    "brewer must not access the organizer judging workspace",
  )
  assert.equal(
    await evaluate(
      `fetch('/api/v1/competitions/${competitionId}/judge-assignments').then(response => response.status)`,
    ),
    403,
    "brewer must not access judge assignments",
  )
  await logout()
  execFileSync("mariadb", [
    "--no-defaults",
    `--socket=${join(temp, "db.sock")}`,
    "--user=root",
    database,
    "-e",
    `DELETE FROM competition_organizers
     WHERE competition_id = '${competitionId}'
       AND user_id = 'e1000000-0000-4000-8000-000000000018'`,
  ])
  await signIn("arrangor02@bryggetest.example")
  assert.equal(
    await evaluate(`fetch('/api/v1/competitions/${competitionId}/judging').then(response => response.status)`),
    200,
    "an organizer in the competition organization can access its judging plan",
  )
  assert.equal(
    await evaluate(`fetch('/api/v1/competitions/${competitionId}/results/preview').then(response => response.status)`),
    200,
    "an organizer in the competition organization can preview unpublished review results",
  )
  await logout()
  await signIn("brygger01@bryggetest.example")
  console.log("Dommerflyt: paneloppdrag, vurdering og tilgangskontroller bestått")

  let sharedRankings
  let peerLinks: string[] | undefined
  for (const sharing of [true, false]) {
    if (!sharing) {
      // The server in this test uses a fresh, disposable database.
      execFileSync("mariadb", [
        "--no-defaults",
        `--socket=${join(temp, "db.sock")}`,
        "--user=root",
        database,
        "-e",
        `UPDATE competitions SET share_category_reviews = FALSE WHERE id = '${archivedCompetitionId}'`,
      ])
    }

    const result = await evaluate<import("../src/api/generated/types.gen").PublishedCompetitionResults>(
      `fetch(${JSON.stringify(endpoint)}).then(response => response.json())`,
    )
    assert.ok(result.publishedAt)
    assert.ok(!Object.hasOwn(result, "myResults"))
    assert.ok(!Object.hasOwn(result, "categoryReviews"))
    const rankedOwnEntries = result.results.map(({ entryId }) => entryId).filter((id) => ownEntries.has(id))
    assert.deepEqual(new Set(result.ownEntryIds), new Set(rankedOwnEntries))
    assert.equal(result.closedRounds?.length ?? 0, 0)
    assert.equal(result.publishedRounds.length, Object.keys(rounds).length)
    const rankings = result.publishedRounds.map(({ id, name, results }) => ({
      id,
      name,
      rows: results.map(({ rank, name }) => ({ rank, name })),
    }))
    if (sharing) sharedRankings = rankings
    else assert.deepEqual(rankings, sharedRankings)

    await send("Page.navigate", { url: "about:blank" })
    await send("Page.navigate", { url: base + competitionPage })
    await waitFor("the published flights", () =>
      evaluate(`!!document.querySelector(${JSON.stringify(`${resultsSelector} > details`)})`),
    )
    await evaluate(`(() => {
      const buttons = Array.from(document.querySelectorAll(${JSON.stringify(`${resultsSelector} > div > button`)}))
      buttons.find(button => button.textContent.trim() === "Vis alle flights").click()
      buttons.find(button => button.textContent.trim() === "Vis alle bedømminger").click()
    })()`)
    const publishedRoundNames = result.publishedRounds.map(({ name }) => name)
    await waitFor("the paginated round results", () =>
      evaluate(`(() => {
        const rounds = ${JSON.stringify(publishedRoundNames)}
        const flights = Array.from(document.querySelectorAll(${JSON.stringify(`${resultsSelector} > details`)}))
          .filter(flight => rounds.some(name => {
            const title = flight.querySelector("summary").textContent.trim()
            return title === name || title.startsWith(name + " · ")
          }))
        return flights.length === rounds.length && flights.every(flight => flight.querySelectorAll("tbody th[scope=row]").length > 0)
      })()`),
    )
    await assertWithinViewport(`${resultsSelector} button:not(table button)`)
    const displayedSections = await evaluate<
      Array<{
        open: boolean
        title: string
        rows: Array<{ name: string; rank: number; reviewVisible: boolean; href: string | null }>
      }>
    >(`Array.from(
      document.querySelectorAll(${JSON.stringify(`${resultsSelector} > details`)}), flight => ({
        open: flight.open,
        title: flight.querySelector("summary").textContent.trim(),
        rows: Array.from(flight.querySelectorAll("tbody th[scope=row]"), heading => {
          const row = heading.closest("tr")
          const button = row.querySelector("button[aria-expanded]")
          return {
            name: heading.firstChild.textContent.trim(),
            rank: Number(row.cells[0].textContent),
            reviewVisible: !!button,
            href: button ? row.nextElementSibling.querySelector("a[download]")?.getAttribute("href") : null,
          }
        }),
      })
    )`)
    const displayed = displayedSections.filter(
      ({ title }) =>
        result.publishedRounds.some(({ name }) => title === name || title.startsWith(name + " · ")) ||
        result.closedRounds.some(({ roundName }) => title === roundName || title.startsWith(roundName + " · ")),
    )
    assert.equal(displayed.length, result.publishedRounds.length + result.closedRounds.length)
    const links: { href: string; roundId: string }[] = []
    const otherLinks: string[] = []
    for (const round of result.publishedRounds) {
      assert.equal(round.name, rounds[round.id])
      const matches = displayed.filter(({ title }) => title === round.name || title.startsWith(round.name + " · "))
      assert.equal(matches.length, 1, round.name)
      const [flight] = matches
      assert.ok(flight.open)
      assert.deepEqual(
        flight.rows.map(({ rank, name }) => ({ rank, name })),
        round.results.map(({ rank, name }) => ({ rank, name })),
      )

      const ownIds = new Set(round.myResults.map(({ result }) => result.entryId))
      const sharedIds = new Set(round.categoryReviews.map(({ result }) => result.entryId))
      if (!sharing) assert.equal(sharedIds.size, 0)
      for (const [index, { entryId }] of round.results.entries()) {
        const row = flight.rows[index]
        assert.equal(ownIds.has(entryId), ownEntries.has(entryId))
        assert.equal(row.reviewVisible, ownEntries.has(entryId) || sharedIds.has(entryId))
        if (!row.reviewVisible) {
          assert.equal(row.href, null)
          continue
        }
        assert.equal(row.href, `${endpoint}/${entryId}/judge-sheets.pdf?lang=nb&roundId=${round.id}`)
        assert.ok(row.href)
        links.push({ href: row.href, roundId: round.id })
        if (!ownIds.has(entryId)) otherLinks.push(row.href)
      }
    }
    assert.equal(links.length, sharing ? 39 : 4)
    if (sharing) {
      peerLinks = otherLinks
      assert.equal(peerLinks.length, 35)
    } else {
      assert.ok(peerLinks)
      for (const href of peerLinks) {
        assert.equal(await evaluate(`fetch(${JSON.stringify(href)}).then(response => response.status)`), 404, href)
      }
    }

    for (const { href, roundId } of links) {
      const pdf = await evaluate<{ status: number; attachment: string; data: string }>(`(async () => {
        const response = await fetch(${JSON.stringify(href)})
        const data = await new Promise((resolve, reject) => {
          response.blob().then(blob => {
            const reader = new FileReader()
            reader.onload = () => resolve(reader.result.split(",")[1])
            reader.onerror = reject
            reader.readAsDataURL(blob)
          }, reject)
        })
        return { status: response.status, attachment: response.headers.get("content-disposition"), data }
      })()`)
      assert.equal(pdf.status, 200, href)
      assert.match(pdf.attachment, /^attachment/)
      const file = `review-${downloads.length}.pdf`
      await writeFile(join(temp, file), Buffer.from(pdf.data, "base64"))
      downloads.push({ file, roundId })
    }
    console.log(`Deling ${sharing ? "på" : "av"}: ${displayed.length} flights, ${links.length} PDF-lenker`)
  }
  await writeFile(join(temp, "downloads.json"), JSON.stringify(downloads))
} finally {
  socket?.close()
  chrome?.kill()
  await new Promise<void>((resolve, reject) => {
    frontend.httpServer.close((error) => (error ? reject(error) : resolve()))
    if ("closeAllConnections" in frontend.httpServer) frontend.httpServer.closeAllConnections()
  })
}
