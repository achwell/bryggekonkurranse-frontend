import { useQuery, type QueryClient } from "@tanstack/react-query"

import {
  getCompetition,
  getCompetitionOrganizers,
  listCompetitionsPage,
  listMyJudgeAssignments,
} from "@/api/client"
import type { CompetitionDetails, PagedList } from "@/types"

export const competitionListKeys = {
  all: ["competitions"] as const,
  organization: (organizationId?: string) => [...competitionListKeys.all, organizationId ?? null] as const,
}

export const useCompetitionsQuery = (organizationId?: string, enabled = true) =>
  useQuery<CompetitionDetails[]>({
    queryKey: competitionListKeys.organization(organizationId),
    enabled,
    queryFn: async ({ signal }) =>
      (
        await listCompetitionsPage({
          query: { ...(organizationId ? { organizationId } : {}), page: 0, size: 100 },
          cache: "no-store",
          signal,
          throwOnError: true,
        })
      ).data.items,
  })

export const competitionOrganizerKeys = {
  all: ["competition-organizers"] as const,
  detail: (competitionId: string) => [...competitionOrganizerKeys.all, competitionId] as const,
}

export const useCompetitionOrganizersQuery = (competitionId: string) =>
  useQuery({
    queryKey: competitionOrganizerKeys.detail(competitionId),
    queryFn: async ({ signal }) =>
      (
        await getCompetitionOrganizers({
          path: { id: competitionId },
          cache: "no-store",
          signal,
          throwOnError: true,
        })
      ).data,
  })

export const competitionDetailKeys = {
  all: ["competition-detail"] as const,
  detail: (competitionId: string) => [...competitionDetailKeys.all, competitionId] as const,
}

type CompetitionPageParams = {
  organizationId?: string
  page: number
  size?: number
  archived: boolean
  search: string
  sort: string
  direction: string
}

export const competitionPageKeys = {
  all: ["competition-pages"] as const,
  page: (params: CompetitionPageParams) => [...competitionPageKeys.all, params] as const,
}

export const invalidateCompetitionPages = (queryClient: QueryClient) =>
  queryClient.invalidateQueries({ queryKey: competitionPageKeys.all })

export const useCompetitionsPageQuery = (params: CompetitionPageParams, enabled = true) =>
  useQuery<PagedList<CompetitionDetails>>({
    queryKey: competitionPageKeys.page(params),
    enabled,
    placeholderData: (previousPage) => previousPage,
    queryFn: async ({ signal }) =>
      (
        await listCompetitionsPage({
          query: {
            page: params.page,
            size: params.size ?? 10,
            archived: params.archived,
            search: params.search,
            sort: params.sort,
            direction: params.direction,
            organizationId: params.organizationId,
          },
          cache: "no-store",
          signal,
          throwOnError: true,
        })
      ).data,
  })

export const useCompetitionByIdQuery = (competitionId: string, enabled = true) =>
  useQuery({
    queryKey: competitionDetailKeys.detail(competitionId),
    enabled,
    queryFn: async ({ signal }) =>
      (
        await getCompetition({
          path: { id: competitionId },
          cache: "no-store",
          signal,
          throwOnError: true,
        })
      ).data,
  })

export const judgeAssignmentCompetitionIdsKey = ["judge-assignment-competition-ids"] as const

export const useJudgeAssignmentCompetitionIdsQuery = (enabled = true) =>
  useQuery({
    queryKey: judgeAssignmentCompetitionIdsKey,
    enabled,
    queryFn: async ({ signal }): Promise<string[]> => {
      const response = await listMyJudgeAssignments({
        signal,
        cache: "no-store",
        throwOnError: true,
      })
      return response.data
    },
  })
