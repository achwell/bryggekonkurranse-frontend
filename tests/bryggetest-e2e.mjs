import assert from "node:assert/strict"
import { execFileSync, spawn } from "node:child_process"
import { once } from "node:events"
import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { setTimeout as delay } from "node:timers/promises"

import { preview } from "vite"

const [backendPort, temp, database, competitionId] = process.argv.slice(2)
const rounds = JSON.parse(await readFile(join(temp, "rounds.json"), "utf8"))
const endpoint = `/api/v1/competitions/${competitionId}/results`
const competitionPage = `/konkurranser?konkurranse=${competitionId}`
const resultsSelector = 'section[aria-label="Resultater"]'

const waitFor = async (description, probe) => {
  for (let attempt = 0; attempt < 100; attempt++) {
    const value = await probe()
    if (value) return value
    await delay(100)
  }
  throw new Error(`Timed out waiting for ${description}`)
}

const frontend = await preview({
  configFile: false,
  preview: {
    host: "127.0.0.1",
    port: 0,
    proxy: { "/api": `http://127.0.0.1:${backendPort}` },
  },
})
const base = `http://127.0.0.1:${frontend.httpServer.address().port}`
let chrome
let socket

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
  const pages = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json()
  socket = new WebSocket(pages.find(({ type }) => type === "page").webSocketDebuggerUrl)
  await Promise.race([
    once(socket, "open"),
    once(socket, "error").then(() => {
      throw new Error("Could not connect to Chrome")
    }),
  ])
  let nextId = 0
  const pending = new Map()
  socket.addEventListener("message", ({ data }) => {
    const response = JSON.parse(data)
    pending.get(response.id)?.(response)
    pending.delete(response.id)
  })

  const send = (method, params) =>
    new Promise((resolve) => {
      const id = ++nextId
      pending.set(id, resolve)
      socket.send(JSON.stringify({ id, method, params }))
    })
  const evaluate = async (expression) => {
    const { result, error } = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })
    assert.ok(!error && !result.exceptionDetails, JSON.stringify(error ?? result.exceptionDetails))
    return result.result.value
  }

  const signIn = async (email) => {
    await send("Page.navigate", { url: `${base}/innlogging` })
    await waitFor("the login form", () => evaluate('!!document.querySelector("input[type=password]")'))
    await evaluate(`(() => {
      const form = document.querySelector("input[type=password]").form
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set
      for (const [type, value] of [["email", ${JSON.stringify(email)}], ["password", "BryggeTest-2026!"]]) {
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

  const assertWithinViewport = async (selector) => {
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
  await signIn("arrangor01@bryggetest.example")
  execFileSync("mariadb", [
    "--no-defaults",
    `--socket=${join(temp, "db.sock")}`,
    "--user=root",
    database,
    "-e",
    `INSERT INTO competitions (id, organizer_id, name)
     SELECT UUID(), organizer_id, CONCAT('Bryggetest ', seq)
     FROM competitions JOIN seq_1_to_10 WHERE id = '${competitionId}';
     INSERT INTO competition_judging_stages (competition_id, stage, stage_position, advance_count)
     SELECT competition.id, stage, stage_position, advance_count
     FROM competitions competition CROSS JOIN competition_judging_stages source
     WHERE competition.name LIKE 'Bryggetest %' AND source.competition_id = '${competitionId}'`,
  ])
  await send("Page.navigate", { url: base + "/konkurranser" })
  const search = 'main input[type="search"]'
  const findCompetition = 'main a[href="' + competitionPage + '"]'
  const sortHeader = "main th[aria-sort]"
  await waitFor("the competition list", () => evaluate(`!!document.querySelector(${JSON.stringify(search)})`))
  await evaluate(`(() => {
    const field = document.querySelector(${JSON.stringify(search)})
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(field, "Bryggetest")
    field.dispatchEvent(new Event("input", { bubbles: true }))
    document.querySelector(${JSON.stringify(sortHeader + " button")}).click()
  })()`)
  await waitFor("descending competition names", () =>
    evaluate(`document.querySelector(${JSON.stringify(sortHeader)})?.ariaSort === "descending"`),
  )
  assert.equal(await evaluate(`!!document.querySelector(${JSON.stringify(findCompetition)})`), false)
  await evaluate(
    `Array.from(document.querySelectorAll("main button")).find(button => button.textContent === "Neste").click()`,
  )
  await waitFor("Bryggetest on the second page", () =>
    evaluate(`!!document.querySelector(${JSON.stringify(findCompetition)})`),
  )
  await evaluate(`document.querySelector(${JSON.stringify(findCompetition)}).click()`)
  const backLink = 'main a[href="/konkurranser"]'
  await waitFor("the organiser's competition actions", () =>
    evaluate(
      `Array.from(document.querySelectorAll("main button")).some(button => button.textContent === "Slett konkurranse")`,
    ),
  )
  const createButton =
    'Array.from(document.querySelectorAll("main button")).find(button => button.textContent === "Opprett konkurranse")'
  assert.equal(await evaluate(`!!(${createButton})`), false)
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(search)}).getClientRects().length`), 0)
  await assertWithinViewport('main section[aria-label="Bryggetest"] > div:first-child :is(button, a)')
  assert.equal(
    await evaluate(`document.querySelector(${JSON.stringify(backLink)}).textContent`),
    "Tilbake til konkurranser",
  )
  await evaluate(`document.querySelector(${JSON.stringify(backLink)}).click()`)
  await waitFor("the competition list with the create action", () => evaluate(`!!(${createButton})`))
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(search)}).getClientRects().length`), 1)
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(search)}).value`), "Bryggetest")
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(sortHeader)}).ariaSort`), "descending")
  assert.deepEqual(await evaluate('Array.from(document.querySelectorAll("main tbody a"), link => link.textContent)'), [
    "Bryggetest",
  ])
  await assertWithinViewport('main input[type="search"], main > div > button[type="button"]')
  await evaluate('document.querySelector("header summary").click()')
  await assertWithinViewport("header nav, header summary, header fieldset button")
  await evaluate('document.querySelector("header nav button").click()')
  await waitFor("the organiser to sign out", () =>
    evaluate(`!!document.querySelector('header nav a[href="/innlogging"]')`),
  )
  await signIn("brygger01@bryggetest.example")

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
  const ownEntries = new Set(
    await evaluate(`fetch(${JSON.stringify(entriesEndpoint)}).then(async response =>
    (await response.json()).map(({ id }) => id)
  )`),
  )
  assert.equal(ownEntries.size, 3)

  const downloads = []
  let sharedRankings
  let peerLinks
  for (const sharing of [true, false]) {
    if (!sharing) {
      // The server in this test uses a fresh, disposable database.
      execFileSync("mariadb", [
        "--no-defaults",
        `--socket=${join(temp, "db.sock")}`,
        "--user=root",
        database,
        "-e",
        `UPDATE competitions SET share_category_reviews = FALSE WHERE id = '${competitionId}'`,
      ])
    }

    const result = await evaluate(`fetch(${JSON.stringify(endpoint)}).then(response => response.json())`)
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
    await assertWithinViewport(`${resultsSelector} button:not(table button)`)
    const displayed = await evaluate(`Array.from(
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
    assert.equal(displayed.length, Object.keys(rounds).length)
    const links = []
    const otherLinks = []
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
        links.push({ href: row.href, roundId: round.id })
        if (!ownIds.has(entryId)) otherLinks.push(row.href)
      }
    }
    assert.equal(links.length, sharing ? 39 : 3)
    if (sharing) {
      peerLinks = otherLinks
      assert.equal(peerLinks.length, 36)
    } else {
      for (const href of peerLinks) {
        assert.equal(await evaluate(`fetch(${JSON.stringify(href)}).then(response => response.status)`), 404, href)
      }
    }

    for (const { href, roundId } of links) {
      const pdf = await evaluate(`(async () => {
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
  await new Promise((resolve, reject) => {
    frontend.httpServer.close((error) => (error ? reject(error) : resolve()))
    frontend.httpServer.closeAllConnections()
  })
}
