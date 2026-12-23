import { getJudgingWorkspace } from "@/api/client"
import { client } from "@/api/generated/client.gen"
import { useQuery, type QueryClient } from "@tanstack/react-query"
import type { JudgeAssignment, JudgingWorkspace, PagedList } from "@/types"

type JudgeAssignmentsPageParams = {
  competitionId: string
  page: number
  size: number
  search: string
  direction: "asc" | "desc"
}

export const judgeAssignmentKeys = {
  all: ["judge-assignments"] as const,
  competition: (competitionId: string) => [...judgeAssignmentKeys.all, competitionId] as const,
  page: (params: JudgeAssignmentsPageParams) => [...judgeAssignmentKeys.competition(params.competitionId), params] as const,
}

export const invalidateJudgeAssignments = (queryClient: QueryClient, competitionId: string) =>
  queryClient.invalidateQueries({ queryKey: judgeAssignmentKeys.competition(competitionId) })

export const useJudgeAssignmentsPageQuery = ({ competitionId, page, size, search, direction }: JudgeAssignmentsPageParams) =>
  useQuery({
    queryKey: judgeAssignmentKeys.page({ competitionId, page, size, search, direction }),
    queryFn: async ({ signal }): Promise<PagedList<JudgeAssignment>> => {
      const response = await client.get({
        url: "/api/v1/competitions/{competitionId}/judge-assignments/page",
        path: { competitionId },
        query: { page, size, sort: "name", direction, search },
        cache: "no-store",
        signal,
        throwOnError: true,
      })
      return response.data as PagedList<JudgeAssignment>
    },
  })

export const judgingWorkspaceKeys = {
  all: ["judging-workspace"] as const,
  detail: (competitionId: string) => [...judgingWorkspaceKeys.all, competitionId] as const,
}

export const invalidateJudgingWorkspace = (queryClient: QueryClient, competitionId: string) =>
  queryClient.invalidateQueries({ queryKey: judgingWorkspaceKeys.detail(competitionId) })

export const useJudgingWorkspaceQuery = (competitionId: string) =>
  useQuery({
    queryKey: judgingWorkspaceKeys.detail(competitionId),
    queryFn: async ({ signal }): Promise<JudgingWorkspace> =>
      (
        await getJudgingWorkspace({
          path: { competitionId },
          cache: "no-store",
          signal,
          throwOnError: true,
        })
      ).data,
  })
