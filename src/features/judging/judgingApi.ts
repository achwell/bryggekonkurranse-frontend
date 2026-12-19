import type { FetchBaseQueryError } from "@reduxjs/toolkit/query"

import { getJudgingWorkspace, listJudgeAssignments } from "@/api/client"
import { client } from "@/api/generated/client.gen"
import { authApi, queryError } from "@/features/auth/sessionApi"
import type { JudgeAssignment, JudgingWorkspace, PagedList } from "@/types"

const read = async <T>(request: () => Promise<{ data: T }>): Promise<{ data: T } | { error: FetchBaseQueryError }> => {
  try {
    return { data: (await request()).data }
  } catch (failure) {
    return { error: queryError(failure) }
  }
}

const judgingApi = authApi.injectEndpoints({
  endpoints: (build) => ({
    judgingWorkspace: build.query<JudgingWorkspace, string>({
      queryFn: (competitionId, { signal }) =>
        read(() => getJudgingWorkspace({ path: { competitionId }, cache: "no-store", signal, throwOnError: true })),
      keepUnusedDataFor: 0,
      providesTags: (_result, _error, id) => [{ type: "JudgingWorkspace", id }],
    }),
    judgeAssignments: build.query<JudgeAssignment[], string>({
      queryFn: (competitionId, { signal }) =>
        read(() => listJudgeAssignments({ path: { competitionId }, cache: "no-store", signal, throwOnError: true })),
      keepUnusedDataFor: 0,
      providesTags: (_result, _error, id) => [{ type: "JudgeAssignments", id }],
    }),
    judgeAssignmentsPage: build.query<
      PagedList<JudgeAssignment>,
      {
        competitionId: string
        page: number
        size: number
        search: string
        direction: "asc" | "desc"
      }
    >({
      queryFn: async ({ competitionId, page, size, search, direction }, { signal }) =>
        read(async () => {
          const response = await client.get({
            url: "/api/v1/competitions/{competitionId}/judge-assignments/page",
            path: { competitionId },
            query: { page, size, sort: "name", direction, search },
            cache: "no-store",
            signal,
            throwOnError: true,
          })
          return { data: response.data as PagedList<JudgeAssignment> }
        }),
      keepUnusedDataFor: 0,
      providesTags: (_result, _error, { competitionId }) => [{ type: "JudgeAssignments", id: competitionId }],
    }),
  }),
})

export const { useJudgingWorkspaceQuery, useJudgeAssignmentsQuery, useJudgeAssignmentsPageQuery } = judgingApi
