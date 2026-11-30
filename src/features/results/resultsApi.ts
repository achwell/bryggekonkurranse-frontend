import type { FetchBaseQueryError } from "@reduxjs/toolkit/query"

import { getCompetitionResults, previewCompetitionResults } from "@/api/client"
import { authApi, queryError } from "@/features/auth/sessionApi"
import type { CompetitionResultsPreview, PublishedCompetitionResults } from "@/types"

const read = async <T>(request: () => Promise<{ data: T }>): Promise<{ data: T } | { error: FetchBaseQueryError }> => {
  try {
    return { data: (await request()).data }
  } catch (failure) {
    return { error: queryError(failure) }
  }
}

const resultsApi = authApi.enhanceEndpoints({ addTagTypes: ["CompetitionRanking"] }).injectEndpoints({
  endpoints: (build) => ({
    competitionResults: build.query<PublishedCompetitionResults, string>({
      queryFn: (competitionId, { signal }) =>
        read(() => getCompetitionResults({ path: { competitionId }, cache: "no-store", signal, throwOnError: true })),
      keepUnusedDataFor: 0,
      providesTags: (_result, _error, id) => [{ type: "CompetitionRanking", id }],
    }),
    competitionResultsPreview: build.query<CompetitionResultsPreview, string>({
      queryFn: (competitionId, { signal }) =>
        read(() =>
          previewCompetitionResults({
            path: { competitionId },
            cache: "no-store",
            signal,
            throwOnError: true,
          }),
        ),
      keepUnusedDataFor: 0,
      providesTags: (_result, _error, id) => [{ type: "CompetitionRanking", id }],
    }),
  }),
})

export const { useCompetitionResultsQuery, useCompetitionResultsPreviewQuery } = resultsApi

export const invalidateRanking = (id: string) => resultsApi.util.invalidateTags([{ type: "CompetitionRanking", id }])
