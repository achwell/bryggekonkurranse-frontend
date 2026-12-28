import assert from "node:assert/strict"

import { createServer } from "vite"
import { afterAll, beforeAll, test } from "vitest"

import type { CompetitionDetails, Profile } from "../src/api/generated/types.gen"

let server: Awaited<ReturnType<typeof createServer>>
let resolveCompetitionPageView: typeof import("../src/features/competitions/competitionPageView.ts").resolveCompetitionPageView
let filterJudgeAssignmentCompetitions: typeof import("../src/features/competitions/competitionPageModel.ts").filterJudgeAssignmentCompetitions

const competition = (overrides: Partial<CompetitionDetails> = {}): CompetitionDetails => ({
  id: "c1",
  name: "Contest",
  openToAllBrewers: true,
  styleVersions: [],
  coOrganizerIds: [],
  judgingStages: [],
  preliminaryAdvances: 0,
  categoryFinalAdvances: 0,
  shareCategoryReviews: false,
  showJudgeNames: false,
  status: "JUDGING",
  hasEntries: false,
  hasJudgingBeenDone: false,
  readyForJudging: false,
  ...overrides,
})

const profile: Profile = {
  id: "user-1",
  name: "Test User",
  roles: [],
  organizations: [],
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

beforeAll(async () => {
  server = await createServer({
    server: { middlewareMode: true, preTransformRequests: false, ws: false },
    appType: "custom",
  })
  ;({ resolveCompetitionPageView } = await server.ssrLoadModule("/src/features/competitions/competitionPageView.ts"))
  ;({ filterJudgeAssignmentCompetitions } = await server.ssrLoadModule(
    "/src/features/competitions/competitionPageModel.ts",
  ))
})

afterAll(async () => {
  await server?.close()
})

test("competition page resolves the list when no competition is selected", () => {
  assert.deepEqual(resolveCompetitionPageView([competition()], null), { kind: "list" })
})

test("judge view contains only competitions with an assigned judging task", () => {
  const competitions = [competition({ id: "assigned" }), competition({ id: "unassigned" })]
  assert.deepEqual(filterJudgeAssignmentCompetitions(competitions, ["assigned"]), [competitions[0]])
})

test("competition page resolves the selected competition to detail", () => {
  const contest = competition()
  assert.deepEqual(resolveCompetitionPageView([contest], "c1"), { kind: "detail", competition: contest })
})

test("competition page marks an unknown selected competition as not found", () => {
  assert.deepEqual(resolveCompetitionPageView([], "missing"), { kind: "notFound", competitionId: "missing" })
})

test("competition page model has a loading variant without ready data", async () => {
  const { createCompetitionPageModel } = (await server.ssrLoadModule(
    "/src/features/competitions/competitionPageModel.ts",
  )) as typeof import("../src/features/competitions/competitionPageModel.ts")
  const refetch = () => undefined
  const refreshSession = async () => undefined
  const model = createCompetitionPageModel({
    isLoading: true,
    isError: false,
    requestedId: null,
    ownEntriesLoading: false,
    ownEntriesError: false,
    retryOwnEntries: () => undefined,
    profile,
    refetch,
    refreshSession,
  })
  assert.equal(model.status, "loading")
  assert.equal("competitions" in model, false)
})

test("competition page model keeps the list shell after a first-page error", async () => {
  const { createCompetitionPageModel } = (await server.ssrLoadModule(
    "/src/features/competitions/competitionPageModel.ts",
  )) as typeof import("../src/features/competitions/competitionPageModel.ts")
  const refetch = () => undefined
  const refreshSession = async () => undefined
  const model = createCompetitionPageModel({
    isLoading: false,
    isError: true,
    requestedId: null,
    ownEntriesLoading: false,
    ownEntriesError: false,
    retryOwnEntries: () => undefined,
    profile,
    refetch,
    refreshSession,
  })
  assert.equal(model.status, "ready")
  assert.deepEqual(model.view, { kind: "list" })
  assert.deepEqual(model.competitions, [])
  assert.equal(model.isError, true)
})

test("competition page model has a ready variant with competition data", async () => {
  const { createCompetitionPageModel } = (await server.ssrLoadModule(
    "/src/features/competitions/competitionPageModel.ts",
  )) as typeof import("../src/features/competitions/competitionPageModel.ts")
  const refetch = () => undefined
  const refreshSession = async () => undefined
  const competitions = [competition()]
  const model = createCompetitionPageModel({
    isLoading: false,
    isError: false,
    competitions,
    requestedId: "c1",
    ownEntryIds: ["entry-1"],
    ownEntriesLoading: true,
    ownEntriesError: false,
    retryOwnEntries: () => undefined,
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
