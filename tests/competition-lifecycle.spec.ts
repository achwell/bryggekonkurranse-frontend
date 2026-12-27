import { expect, request, test, type APIRequestContext } from "@playwright/test"
import { randomUUID } from "node:crypto"

const base = process.env.E2E_BASE_URL ?? "http://127.0.0.1:5173"
const password = "Lifecycle-test-2026!"
type Json = Record<string, any>

async function body<T extends Json>(response: Awaited<ReturnType<APIRequestContext["get"]>>): Promise<T> {
  const text = await response.text()
  expect(response.status(), `${response.url()} returned ${text}`).toBeLessThan(300)
  return (text ? JSON.parse(text) : {}) as T
}

async function client() {
  const api = await request.newContext({ baseURL: base, extraHTTPHeaders: { Accept: "application/json" } })
  return {
    api,
    async write(method: "post" | "put", path: string, data: Json) {
      const csrf = await body<{ token: string; headerName: string }>(await api.get("/api/v1/auth/csrf"))
      const response = await api[method](path, { data, headers: { [csrf.headerName]: csrf.token } })
      return body<Json>(response)
    },
    async get(path: string) {
      return body<Json>(await api.get(path))
    },
  }
}

function profile(email: string, firstName: string, breweryName?: string, judge = false) {
  return {
    first_name: firstName,
    last_name: "E2E",
    address: "Testgata 1",
    zip: "0123",
    city: "Oslo",
    phone: "+4712345678",
    email,
    brewery_name: breweryName,
    judge_qualifications: judge ? ["NORBRYGG"] : [],
  }
}

async function login(email: string) {
  const c = await client()
  const csrf = await c.get("/api/v1/auth/csrf")
  const response = await c.api.post("/api/v1/auth/login", {
    form: { email, password },
    headers: { [csrf.headerName]: csrf.token },
  })
  expect(response.status(), await response.text()).toBeLessThan(300)
  return c
}

test("creates an organization and completes one-round, category-final, and flight/category/overall competitions", async () => {
  test.setTimeout(180_000)
  const run = randomUUID().slice(0, 8)
  const adminEmail = `admin-${run}@lifecycle.test`
  const organizerEmail = `organizer-${run}@lifecycle.test`
  const brewerEmail = `brewer-${run}@lifecycle.test`
  const judgeEmails = [`judge-a-${run}@lifecycle.test`, `judge-b-${run}@lifecycle.test`]
  const bootstrap = await client()

  await bootstrap.write("post", "/api/v1/auth/register-organization", {
    account: { password, profile: profile(adminEmail, "Admin") },
    organization: { name: `Lifecycle ${run}`, organizationNumber: `${run.replace(/\D/g, "")}123456789`.slice(0, 9) },
  })
  const admin = await login(adminEmail)
  const organizations = await admin.get("/api/v1/admin/organizations")
  const organization = organizations.find((o: Json) => o.name === `Lifecycle ${run}`).id as string

  const registered = new Map<string, string>()
  for (const [email, name, judge] of [[organizerEmail, "Organizer", false], [brewerEmail, "Brewer", false], ...judgeEmails.map((e, i) => [e, `Judge${i}`, true])] as [string, string, boolean][]) {
    await bootstrap.write("post", "/api/v1/auth/register", { password, profile: profile(email, name, name === "Brewer" ? `Brewery ${run}` : undefined, judge) })
    const person = await login(email)
    registered.set(email, (await person.get("/api/v1/auth/me")).id)
    await person.api.dispose()
  }
  const organizerId = registered.get(organizerEmail)!
  const judgeIds = judgeEmails.map((email) => registered.get(email)!)
  await admin.write("put", `/api/v1/admin/users/organizations/${organization}/memberships`, { userId: organizerId, roles: ["ORGANIZER"], member: true })
  for (const id of judgeIds) {
    await admin.write("put", `/api/v1/admin/users/organizations/${organization}/memberships`, { userId: id, roles: ["JUDGE"], member: true })
    const judgeEmail = judgeEmails[judgeIds.indexOf(id)]
    await admin.write("put", `/api/v1/admin/users/${id}`, {
      profile: profile(judgeEmail, "Judge", undefined, true),
      roles: ["BREWER"],
      judgeQualifications: ["NORBRYGG"],
    })
    await admin.write("put", `/api/v1/admin/users/${id}/judge-active`, { active: true })
  }

  const catalog = await admin.get("/api/v1/style-guidelines")
  const summary = catalog.find((g: Json) => g.beverageType === "BEER")
  expect(summary, "test database needs at least one beer style guideline").toBeTruthy()
  const guideline = await admin.get(`/api/v1/style-guidelines/${summary.id}`)
  const versionId = guideline.versions.find((v: Json) => v.isDefault)?.id ?? guideline.versions[0].id
  const version = await admin.get(`/api/v1/style-guidelines/${guideline.id}/versions/${versionId}`)
  const category = version.categories.find((c: Json) => c.styles.length)
  const organizer = await login(organizerEmail)
  const brewer = await login(brewerEmail)

  async function competition(label: string, stages: string[], flights: number) {
    const created = await organizer.write("post", "/api/v1/competitions", {
      name: `${label} ${run}`,
      organizationId: organization,
      openToAllBrewers: true,
      styleVersionIds: [versionId],
      judgingStages: stages,
      preliminaryAdvances: 1,
      categoryFinalAdvances: 1,
      status: "PLANNING",
    })
    const id = created.id as string
    const detail = await organizer.get(`/api/v1/competitions/${id}`)
    await organizer.write("put", `/api/v1/competitions/${id}`, { ...detail, styleVersionIds: [versionId], status: "REGISTRATION" })
    const entryStyles = await brewer.get(`/api/v1/competitions/${id}/entries/styles`)
    const chosenStyle = entryStyles.find((s: Json) => s.versionId === versionId && s.categoryNumber === category.number)
    expect(chosenStyle, `category ${category.number} should expose a registrable style; got ${JSON.stringify(entryStyles)}`).toBeTruthy()
    const entries: string[] = []
    for (let n = 0; n < flights; n++) {
      const entry = await brewer.write("post", `/api/v1/competitions/${id}/entries`, {
        name: `${label} beer ${n + 1}`,
        styleId: chosenStyle.styleId,
        abv: 5,
        ibu: 25,
        ebc: 10,
        brewDate: new Date().toISOString().slice(0, 10),
      })
      entries.push(entry.id)
    }
    const ws = await organizer.get(`/api/v1/competitions/${id}/judging`)
    const site = ws.sites.find((s: Json) => s.categoryNumber === category.number && s.versionId === versionId)
    expect(site, "competition should create a judging site for its selected category").toBeTruthy()
    await organizer.write("put", `/api/v1/competitions/${id}/judging/sites/${site.id}`, { name: site.name, judgeIds })
    const panel = await organizer.write("post", `/api/v1/competitions/${id}/judging/panels`, { name: `${label} panel`, siteId: site.id, judgeIds })
    async function prepareRound(stage: string, ids: string[], name: string) {
      const createdRound = await organizer.write("post", `/api/v1/competitions/${id}/judging/rounds`, { siteId: site.id, stage, name, entryIds: ids })
      await organizer.write("put", `/api/v1/competitions/${id}/judging/rounds/${createdRound.id}/panel`, { panelId: panel.id })
      return createdRound
    }
    async function judgeAndClose(createdRound: Json, ids: string[]) {
      for (const email of judgeEmails) {
        const judge = await login(email)
        const assignments = await judge.get(`/api/v1/competitions/${id}/judge-assignments`)
        for (const assignment of assignments.filter((a: Json) => a.round?.id === createdRound.id)) {
          await judge.write("put", `/api/v1/competitions/${id}/judge-assignments/${assignment.id}`, {
            sheet: {
              qualification: "NORBRYGG", container: "GLASS_BOTTLE", fill: "NORMAL",
              aroma: { score: 15, description: "Clean" }, appearance: { score: 5, description: "Clear" },
              color: "GOLD", clarity: "CLEAR", particles: false,
              flavor: { score: 25, description: "Balanced" }, mouthfeel: { score: 5, description: "Smooth" },
              body: "MEDIUM", carbonation: "MEDIUM",
            }, feedback: "Good test beer", date: new Date().toISOString().slice(0, 10),
          })
        }
        await judge.api.dispose()
      }
      await organizer.write("post", `/api/v1/competitions/${id}/judging/rounds/${createdRound.id}/close`, {})
      return ids.slice(0, 1)
    }

    const preliminary: Json[] = []
    if (stages.includes("PRELIMINARY")) {
      const groups = Array.from({ length: flights }, (_, i) => entries.filter((_, j) => j % flights === i))
      for (let i = 0; i < groups.length; i++) if (groups[i].length) {
        preliminary.push({ round: await prepareRound("PRELIMINARY", groups[i], `${label} flight ${i + 1}`), entries: groups[i] })
      }
    }
    const latest = await organizer.get(`/api/v1/competitions/${id}`)
    await organizer.write("put", `/api/v1/competitions/${id}`, { ...latest, styleVersionIds: [versionId], status: "JUDGING" })
    for (const item of preliminary) await judgeAndClose(item.round, item.entries)
    if (stages.includes("CATEGORY_FINAL")) {
      const ids = entries.slice(0, 1)
      await judgeAndClose(await prepareRound("CATEGORY_FINAL", ids, `${label} category final`), ids)
    }
    if (stages.includes("OVERALL_FINAL")) {
      const ids = entries.slice(0, 1)
      await judgeAndClose(await prepareRound("OVERALL_FINAL", ids, `${label} overall final`), ids)
    }
    await organizer.write("post", `/api/v1/competitions/${id}/results/publish`, {})
    const results = await organizer.get(`/api/v1/competitions/${id}/results/preview`)
    expect(results).toBeTruthy()
    const completed = await organizer.get(`/api/v1/competitions/${id}`)
    await organizer.write("put", `/api/v1/competitions/${id}`, { ...completed, styleVersionIds: [versionId], status: "COMPLETED" })
    expect((await organizer.get(`/api/v1/competitions/${id}`)).status).toBe("COMPLETED")
  }

  await competition("One round", ["PRELIMINARY"], 1)
  await competition("Preliminary and category final", ["PRELIMINARY", "CATEGORY_FINAL"], 2)
  await competition("Flights, category and overall finals", ["PRELIMINARY", "CATEGORY_FINAL", "OVERALL_FINAL"], 4)
  await admin.api.dispose()
  await organizer.api.dispose()
  await brewer.api.dispose()
})
