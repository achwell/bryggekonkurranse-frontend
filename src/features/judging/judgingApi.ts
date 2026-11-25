import type { FetchBaseQueryError } from "@reduxjs/toolkit/query"

import { getJudgingWorkspace, listJudgeAssignments } from "@/api/client"
import type { JudgeAssignment, JudgingWorkspace } from "@/api/generated"
import { authApi, queryError } from "@/features/auth/sessionApi"

const read = async <T>(request: () => Promise<{ data: T }>): Promise<{ data: T } | { error: FetchBaseQueryError }> => {
  try {
    return { data: (await request()).data }
  } catch (failure) {
    return { error: queryError(failure) }
  }
}

const judgingApi = authApi.enhanceEndpoints({ addTagTypes: ["JudgingWorkspace"] }).injectEndpoints({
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
    }),
  }),
})

export const { useJudgingWorkspaceQuery, useJudgeAssignmentsQuery } = judgingApi

export const invalidateJudgingWorkspace = (id: string) =>
  judgingApi.util.invalidateTags([{ type: "JudgingWorkspace", id }])
