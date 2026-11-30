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

  await send("Page.navigate", { url: `${base}/innlogging` })
  await waitFor("the login form", () => evaluate('!!document.querySelector("input[type=password]")'))
  await evaluate(`(() => {
    const form = document.querySelector("input[type=password]").form
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set
    for (const [type, value] of [["email", "brygger01@bryggetest.example"], ["password", "BryggeTest-2026!"]]) {
      const input = form.querySelector("input[type=" + type + "]")
      setValue.call(input, value)
      input.dispatchEvent(new Event("input", { bubbles: true }))
    }
    form.requestSubmit()
  })()`)
  await waitFor("Brygger 01 to sign in", () =>
    evaluate(`fetch("/api/v1/auth/me").then(async response =>
    response.ok && (await response.json()).profile.email === "brygger01@bryggetest.example"
  )`),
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
