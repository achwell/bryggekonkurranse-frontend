// @vitest-environment node

import assert from "node:assert/strict"
import { test } from "vitest"

import ts from "typescript"

import type { JudgingStage } from "../src/types"

type AdvancementModule = typeof import("../src/features/judging/advancement.ts")
const source: AdvancementModule = await import("../src/features/judging/advancement.ts", {
  with: { "resolution-mode": "import" },
}).catch(async () => {
  const fs = await import("node:fs/promises")
  const { pathToFileURL } = await import("node:url")
  const path = new URL("../src/features/judging/advancement.ts", import.meta.url)
  const javascript = ts.transpile(await fs.readFile(path, "utf8"), { module: ts.ModuleKind.ESNext })
  const tempPath = new URL("../.advancement-test-temp.mjs", import.meta.url)
  await fs.writeFile(tempPath, javascript)
  try {
    return (await import(`${pathToFileURL(tempPath.pathname).href}?test=${Date.now()}`)) as AdvancementModule
  } finally {
    await fs.rm(tempPath, { force: true })
  }
})

test("suggests top entries independently per category", () => {
  const result = source.suggestAdvancements(
    [
      { id: "a", categoryId: "one", total: 50, count: 1 },
      { id: "b", categoryId: "one", total: 40, count: 1 },
      { id: "c", categoryId: "two", total: 35, count: 1 },
    ],
    1,
  )
  assert.deepEqual([...result.suggestedIds].sort(), ["a", "c"])
  assert.equal(result.hasTie, false)
})

test("leaves entries tied at the advancement boundary for organiser decision", () => {
  const result = source.suggestAdvancements(
    [
      { id: "a", categoryId: "one", total: 50, count: 1 },
      { id: "b", categoryId: "one", total: 40, count: 1 },
      { id: "c", categoryId: "one", total: 40, count: 1 },
    ],
    2,
  )
  assert.deepEqual([...result.suggestedIds], ["a"])
  assert.equal(result.hasTie, true)
})

test("compares averages exactly when review counts differ", () => {
  const result = source.suggestAdvancements(
    [
      { id: "a", categoryId: "one", total: 90, count: 2 },
      { id: "b", categoryId: "one", total: 45, count: 1 },
    ],
    1,
  )
  assert.deepEqual([...result.suggestedIds], [])
  assert.equal(result.hasTie, true)
})

const availableStages = source.availableJudgingStages
const buildJudgingRoundModel = source.buildJudgingRoundModel
const availableEntriesForRound = source.availableEntriesForRound
const availableSitesForRound = source.availableSitesForRound
const totalEligibleScores = source.totalEligibleScores
const allEntriesHaveScores = source.allEntriesHaveScores
const stages: JudgingStage[] = ["PRELIMINARY", "CATEGORY_FINAL", "OVERALL_FINAL"]
type StageInput = Parameters<typeof availableStages>[0]
const stageInput = (
  overrides: Partial<Omit<StageInput, "roundModel">> & { rounds?: StageInput["roundModel"]["rounds"] } = {},
) => {
  const { rounds = [], ...stageOverrides } = overrides
  return {
    stages,
    activeEntryIds: ["a", "b"],
    categoryByEntryId: new Map([
      ["a", "site-a"],
      ["b", "site-b"],
    ]),
    ...stageOverrides,
    roundModel: buildJudgingRoundModel(rounds),
  }
}

test("builds one stage model containing rounds and their scheduled entry IDs", () => {
  const model = buildJudgingRoundModel([
    { stage: "PRELIMINARY", closed: true, siteId: "site-a", entryIds: ["a", "b"] },
    { stage: "PRELIMINARY", closed: false, siteId: "site-b", entryIds: ["b", "c"] },
    { stage: "CATEGORY_FINAL", closed: false, siteId: "site-a", entryIds: ["a"] },
  ])
  assert.equal(model.roundsByStage.get("PRELIMINARY")?.length, 2)
  assert.deepEqual([...(model.entryIdsByStage.get("PRELIMINARY") ?? [])].sort(), ["a", "b", "c"])
  assert.deepEqual([...(model.entryIdsByStage.get("CATEGORY_FINAL") ?? [])], ["a"])
})

test("allows initial preliminary rounds when active entries remain unscheduled", () => {
  assert.deepEqual(availableStages(stageInput()), ["PRELIMINARY"])
})

test("does not allow a later stage while an earlier round remains open", () => {
  const available = availableStages(
    stageInput({
      rounds: [{ stage: "PRELIMINARY", closed: false, siteId: "site-a", entryIds: ["a"] }],
    }),
  )
  assert.deepEqual(available, ["PRELIMINARY"])
})

test("requires all active entries to appear in the first stage before advancing", () => {
  const available = availableStages(
    stageInput({
      rounds: [{ stage: "PRELIMINARY", closed: true, siteId: "site-a", entryIds: ["a"] }],
    }),
  )
  assert.deepEqual(available, ["PRELIMINARY"])
})

test("allows category finals only for unscheduled categories and overall final after category finals", () => {
  const categoryFinal = availableStages(
    stageInput({
      rounds: [
        { stage: "PRELIMINARY", closed: true, siteId: "site-a", entryIds: ["a"] },
        { stage: "PRELIMINARY", closed: true, siteId: "site-b", entryIds: ["b"] },
        { stage: "CATEGORY_FINAL", closed: false, siteId: "site-a", entryIds: ["a"] },
      ],
    }),
  )
  assert.deepEqual(categoryFinal, ["CATEGORY_FINAL"])

  const overallFinal = availableStages(
    stageInput({
      rounds: [
        { stage: "PRELIMINARY", closed: true, siteId: "site-a", entryIds: ["a"] },
        { stage: "PRELIMINARY", closed: true, siteId: "site-b", entryIds: ["b"] },
        { stage: "CATEGORY_FINAL", closed: true, siteId: "site-a", entryIds: ["a"] },
        { stage: "CATEGORY_FINAL", closed: true, siteId: "site-b", entryIds: ["b"] },
      ],
    }),
  )
  assert.deepEqual(overallFinal, ["OVERALL_FINAL"])
})

test("selects eligible entries and sites for category and overall finals", () => {
  const entries = [{ id: "a" }, { id: "b" }]
  const categories = new Map([
    ["a", "site-a"],
    ["b", "site-b"],
  ])
  assert.deepEqual(
    availableEntriesForRound({
      entries,
      siteId: "site-a",
      categoryByEntryId: categories,
      scheduledEntryIds: new Set(),
      overallFinal: false,
    }).map(({ id }) => id),
    ["a"],
  )
  assert.deepEqual(
    availableEntriesForRound({
      entries,
      siteId: "site-a",
      categoryByEntryId: categories,
      scheduledEntryIds: new Set(["a"]),
      overallFinal: true,
    }).map(({ id }) => id),
    ["b"],
  )
  assert.deepEqual(
    availableSitesForRound({
      sites: [{ id: "site-a" }, { id: "site-b" }],
      entries,
      categoryByEntryId: categories,
      scheduledEntryIds: new Set(["a"]),
      usedSiteIds: new Set(["site-b"]),
      categoryFinal: true,
      overallFinal: false,
    }),
    [],
  )
  assert.deepEqual(
    availableSitesForRound({
      sites: [{ id: "site-a" }, { id: "site-b" }],
      entries,
      categoryByEntryId: categories,
      scheduledEntryIds: new Set(["a"]),
      usedSiteIds: new Set(),
      categoryFinal: false,
      overallFinal: false,
    }).map(({ id }) => id),
    ["site-b"],
  )
})

test("totals only scored, eligible assignments from the previous rounds", () => {
  const result = totalEligibleScores(
    [
      { round: { id: "previous" }, ineligible: false, review: { score: 42 } },
      { round: { id: "previous" }, ineligible: true, review: { score: 99 } },
      { round: { id: "previous" }, ineligible: false, review: null },
      { round: { id: "other" }, ineligible: false, review: { score: 80 } },
    ],
    new Set(["previous"]),
  )
  assert.deepEqual(result, { total: 42, count: 1 })
})

test("requires at least one eligible score for every entry before advancement", () => {
  assert.equal(
    allEntriesHaveScores(
      ["a", "b"],
      new Map([
        ["a", { total: 40, count: 2 }],
        ["b", { total: 0, count: 0 }],
      ]),
    ),
    false,
  )
  assert.equal(
    allEntriesHaveScores(
      ["a", "b"],
      new Map([
        ["a", { total: 40, count: 2 }],
        ["b", { total: 35, count: 1 }],
      ]),
    ),
    true,
  )
})
