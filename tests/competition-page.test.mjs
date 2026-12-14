import assert from "node:assert/strict"
import { after, before, test } from "node:test"

import { createServer } from "vite"

let server
let resolveCompetitionPageView
let filterJudgeAssignmentCompetitions

before(async () => {
  server = await createServer({
    server: { middlewareMode: true, preTransformRequests: false, ws: false },
    appType: "custom",
  })
  ;({ resolveCompetitionPageView } = await server.ssrLoadModule("/src/features/competitions/competitionPageView.ts"))
  ;({ filterJudgeAssignmentCompetitions } = await server.ssrLoadModule(
    "/src/features/competitions/competitionPageModel.ts",
  ))
})

after(async () => {
  await server?.close()
})

test("competition page resolves the list when no competition is selected", () => {
  assert.deepEqual(resolveCompetitionPageView([{ id: "c1", name: "Contest" }], null), { kind: "list" })
})

test("judge view contains only competitions with an assigned judging task", () => {
  const competitions = [
    { id: "assigned", name: "Assigned", status: "JUDGING" },
    { id: "unassigned", name: "Unassigned", status: "JUDGING" },
  ]
  assert.deepEqual(filterJudgeAssignmentCompetitions(competitions, ["assigned"]), [competitions[0]])
})

test("competition page resolves the selected competition to detail", () => {
  const competition = { id: "c1", name: "Contest" }
  assert.deepEqual(resolveCompetitionPageView([competition], "c1"), { kind: "detail", competition })
})

test("competition page marks an unknown selected competition as not found", () => {
  assert.deepEqual(resolveCompetitionPageView([], "missing"), { kind: "notFound", competitionId: "missing" })
})

test("competition page model has a loading variant without ready data", async () => {
  const { createCompetitionPageModel } = await server.ssrLoadModule(
    "/src/features/competitions/competitionPageModel.ts",
  )
  const profile = { id: "user-1", roles: [] }
  const refetch = () => undefined
  const refreshSession = async () => undefined
  const model = createCompetitionPageModel({
    isLoading: true,
    isError: false,
    requestedId: null,
    ownEntriesLoading: false,
    profile,
    refetch,
    refreshSession,
  })
  assert.equal(model.status, "loading")
  assert.equal("competitions" in model, false)
})

test("competition page model has an error variant without ready data", async () => {
  const { createCompetitionPageModel } = await server.ssrLoadModule(
    "/src/features/competitions/competitionPageModel.ts",
  )
  const profile = { id: "user-1", roles: [] }
  const refetch = () => undefined
  const refreshSession = async () => undefined
  const model = createCompetitionPageModel({
    isLoading: false,
    isError: true,
    requestedId: null,
    ownEntriesLoading: false,
    profile,
    refetch,
    refreshSession,
  })
  assert.equal(model.status, "error")
  assert.equal("view" in model, false)
})

test("competition page model has a ready variant with competition data", async () => {
  const { createCompetitionPageModel } = await server.ssrLoadModule(
    "/src/features/competitions/competitionPageModel.ts",
  )
  const profile = { id: "user-1", roles: [] }
  const refetch = () => undefined
  const refreshSession = async () => undefined
  const competitions = [{ id: "c1", name: "Contest" }]
  const model = createCompetitionPageModel({
    isLoading: false,
    isError: false,
    competitions,
    requestedId: "c1",
    ownEntryIds: ["entry-1"],
    ownEntriesLoading: true,
    profile,
    refetch,
    refreshSession,
  })
  assert.equal(model.status, "ready")
  assert.deepEqual(model.competitions, competitions)
  assert.deepEqual(model.view, { kind: "detail", competition: competitions[0] })
  assert.deepEqual(model.ownEntryIds, ["entry-1"])
  assert.equal(model.ownEntriesLoading, true)
})
