import { useQuery, type QueryClient } from "@tanstack/react-query"

import {
  getCompetitionResults,
  getCompetitionResultsPage,
  getPublishedRoundResultsPage,
  previewCompetitionResults,
} from "@/api/client"
import type { CompetitionResultsPreview, PublishedCompetitionResults } from "@/types"

type CompetitionResultsPageParams = {
  competitionId: string
  page: number
  size?: number
  search: string
  sort: string
  direction: "asc" | "desc"
}

type CompetitionRoundResultsPageParams = {
  competitionId: string
  roundId: string
  page: number
  size: number
  search: string
  sort: string
  direction: "asc" | "desc"
}

export const competitionRoundResultsKeys = {
  all: ["competition-round-result-pages"] as const,
  competition: (competitionId: string) => [...competitionRoundResultsKeys.all, competitionId] as const,
  page: (params: CompetitionRoundResultsPageParams) =>
    [...competitionRoundResultsKeys.competition(params.competitionId), params] as const,
}

export const useCompetitionRoundResultsPageQuery = (params: CompetitionRoundResultsPageParams, enabled = true) =>
  useQuery({
    queryKey: competitionRoundResultsKeys.page(params),
    enabled,
    queryFn: async ({ signal }) =>
      (
        await getPublishedRoundResultsPage({
          path: { competitionId: params.competitionId, roundId: params.roundId },
          query: {
            page: params.page,
            size: params.size,
            search: params.search,
            sort: params.sort,
            direction: params.direction,
          },
          cache: "no-store",
          signal,
          throwOnError: true,
        })
      ).data,
  })
export const competitionResultPageKeys = {
  all: ["competition-result-pages"] as const,
  competition: (competitionId: string) => [...competitionResultPageKeys.all, competitionId] as const,
  page: (params: CompetitionResultsPageParams) =>
    [...competitionResultPageKeys.competition(params.competitionId), params] as const,
}

export const competitionResultsPreviewKeys = {
  all: ["competition-results-preview"] as const,
  detail: (competitionId: string) => [...competitionResultsPreviewKeys.all, competitionId] as const,
}

export const competitionResultsKeys = {
  all: ["competition-results"] as const,
  detail: (competitionId: string) => [...competitionResultsKeys.all, competitionId] as const,
}

export const invalidateCompetitionResults = (queryClient: QueryClient, competitionId: string) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: competitionResultsKeys.detail(competitionId) }),
    queryClient.invalidateQueries({ queryKey: competitionResultPageKeys.competition(competitionId) }),
    queryClient.invalidateQueries({ queryKey: competitionResultsPreviewKeys.detail(competitionId) }),
    queryClient.invalidateQueries({ queryKey: competitionRoundResultsKeys.competition(competitionId) }),
  ])

export const useCompetitionResultsQuery = (competitionId: string) =>
  useQuery({
    queryKey: competitionResultsKeys.detail(competitionId),
    queryFn: async ({ signal }): Promise<PublishedCompetitionResults> =>
      (
        await getCompetitionResults({
          path: { competitionId },
          query: { includeResults: false },
          cache: "no-store",
          signal,
          throwOnError: true,
        })
      ).data,
  })

export const useCompetitionResultsPageQuery = (
  { competitionId, page, size = 25, search, sort, direction }: CompetitionResultsPageParams,
  enabled = true,
) =>
  useQuery({
    queryKey: competitionResultPageKeys.page({ competitionId, page, size, search, sort, direction }),
    enabled,
    queryFn: async ({ signal }) =>
      (
        await getCompetitionResultsPage({
          path: { competitionId },
          query: { page, size, search, sort, direction },
          cache: "no-store",
          signal,
          throwOnError: true,
        })
      ).data,
  })

export const useCompetitionResultsPreviewQuery = (competitionId: string, enabled = true) =>
  useQuery({
    queryKey: competitionResultsPreviewKeys.detail(competitionId),
    enabled,
    queryFn: async ({ signal }): Promise<CompetitionResultsPreview> =>
      (
        await previewCompetitionResults({
          path: { competitionId },
          cache: "no-store",
          signal,
          throwOnError: true,
        })
      ).data,
  })
