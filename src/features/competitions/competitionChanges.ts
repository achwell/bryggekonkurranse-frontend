import type { QueryClient } from "@tanstack/react-query"

import { invalidateBeerEntries } from "./beerEntriesApi"
import { invalidateCompetitionPages } from "./competitionsApi"
import { invalidateCompetitionResults } from "@/features/results/resultsApi"
import { invalidateJudgeAssignments, invalidateJudgingWorkspace } from "@/features/judging/judgingApi"

export const invalidateEntryChange = (queryClient: QueryClient, competitionId: string) =>
  Promise.all([
    invalidateCompetitionPages(queryClient),
    invalidateBeerEntries(queryClient, competitionId),
    invalidateJudgingWorkspace(queryClient, competitionId),
    invalidateJudgeAssignments(queryClient, competitionId),
  ])

export const invalidateJudgingChange = (
  queryClient: QueryClient,
  competitionId: string,
  { entries = false }: { entries?: boolean } = {},
) =>
  Promise.all([
    invalidateCompetitionPages(queryClient),
    invalidateCompetitionResults(queryClient, competitionId),
    invalidateJudgingWorkspace(queryClient, competitionId),
    invalidateJudgeAssignments(queryClient, competitionId),
    ...(entries ? [invalidateBeerEntries(queryClient, competitionId)] : []),
  ])
