
import { QueryClient } from "@tanstack/react-query"
import { expect, test, vi } from "vitest"

import { beerEntryKeys } from "../src/features/competitions/beerEntriesApi"
import { invalidateEntryChange, invalidateJudgingChange } from "../src/features/competitions/competitionChanges"
import { competitionPageKeys } from "../src/features/competitions/competitionsApi"
import { judgeAssignmentKeys, judgingWorkspaceKeys } from "../src/features/judging/judgingApi"
import {
  competitionResultPageKeys,
  competitionResultsKeys,
  competitionResultsPreviewKeys,
  competitionRoundResultsKeys,
} from "../src/features/results/resultsApi"

const createQueryClient = () => {
  const queryClient = new QueryClient()
  vi.spyOn(queryClient, "invalidateQueries").mockResolvedValue()
  return queryClient
}
const queryKeyCalls = (queryClient: QueryClient) =>
  vi.mocked(queryClient.invalidateQueries).mock.calls.map(([options]) => options?.queryKey)

test("entry changes invalidate TanStack competition, entry and judging caches", async () => {
  const queryClient = createQueryClient()
  await invalidateEntryChange(queryClient, "competition-1")

  expect(queryKeyCalls(queryClient)).toEqual([
    competitionPageKeys.all,
    beerEntryKeys.competition("competition-1"),
    judgingWorkspaceKeys.detail("competition-1"),
    judgeAssignmentKeys.competition("competition-1"),
  ])
})

test("judging changes invalidate results and include entry data only when requested", async () => {
  const queryClient = createQueryClient()
  await invalidateJudgingChange(queryClient, "competition-1", { entries: true })

  expect(queryKeyCalls(queryClient)).toEqual([
    competitionPageKeys.all,
    competitionResultsKeys.detail("competition-1"),
    competitionResultPageKeys.competition("competition-1"),
    competitionResultsPreviewKeys.detail("competition-1"),
    competitionRoundResultsKeys.competition("competition-1"),
    judgingWorkspaceKeys.detail("competition-1"),
    judgeAssignmentKeys.competition("competition-1"),
    beerEntryKeys.competition("competition-1"),
  ])
})

test("entry invalidation marks the real QueryClient cache stale for one competition", async () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 10_000 } } })
  const expectedKeys = [
    competitionPageKeys.all,
    beerEntryKeys.competition("competition-1"),
    judgingWorkspaceKeys.detail("competition-1"),
    judgeAssignmentKeys.competition("competition-1"),
  ]
  const otherCompetitionKey = beerEntryKeys.competition("competition-2")
  for (const queryKey of [...expectedKeys, otherCompetitionKey]) queryClient.setQueryData(queryKey, { cached: true })

  await invalidateEntryChange(queryClient, "competition-1")

  for (const queryKey of expectedKeys) expect(queryClient.getQueryState(queryKey)?.isInvalidated).toBe(true)
  expect(queryClient.getQueryState(otherCompetitionKey)?.isInvalidated).toBe(false)
  queryClient.clear()
})

test("judging invalidation reaches published and round result caches through QueryClient", async () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 10_000 } } })
  const expectedKeys = [
    competitionPageKeys.all,
    competitionResultsKeys.detail("competition-1"),
    competitionResultPageKeys.competition("competition-1"),
    competitionResultsPreviewKeys.detail("competition-1"),
    competitionRoundResultsKeys.competition("competition-1"),
    judgingWorkspaceKeys.detail("competition-1"),
    judgeAssignmentKeys.competition("competition-1"),
  ]
  const entryKey = beerEntryKeys.competition("competition-1")
  for (const queryKey of [...expectedKeys, entryKey]) queryClient.setQueryData(queryKey, { cached: true })

  await invalidateJudgingChange(queryClient, "competition-1")

  for (const queryKey of expectedKeys) expect(queryClient.getQueryState(queryKey)?.isInvalidated).toBe(true)
  expect(queryClient.getQueryState(entryKey)?.isInvalidated).toBe(false)
  queryClient.clear()
})
