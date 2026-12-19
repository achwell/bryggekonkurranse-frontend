import type { FetchBaseQueryError } from "@reduxjs/toolkit/query"

import { previewCompetitionResults } from "@/api/client"
import { client } from "@/api/generated/client.gen"
import { authApi, queryError } from "@/features/auth/sessionApi"
import type { CompetitionResultsPreview, PagedList, PublishedCompetitionResults, RankedBeerResult } from "@/types"

const read = async <T>(request: () => Promise<{ data: T }>): Promise<{ data: T } | { error: FetchBaseQueryError }> => {
  try {
    return { data: (await request()).data }
  } catch (failure) {
    return { error: queryError(failure) }
  }
}

const resultsApi = authApi.injectEndpoints({
  endpoints: (build) => ({
    competitionResults: build.query<PublishedCompetitionResults, string>({
      queryFn: async (competitionId, { signal }) => {
        try {
          const response = await client.get({
            url: `/api/v1/competitions/${competitionId}/results?includeResults=false`,
            signal,
            cache: "no-store",
            throwOnError: true,
          })
          return { data: response.data as PublishedCompetitionResults }
        } catch (failure) {
          return { error: queryError(failure) }
        }
      },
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
    competitionResultsPage: build.query<
      PagedList<RankedBeerResult>,
      { competitionId: string; page: number; size?: number; search: string; sort: string; direction: "asc" | "desc" }
    >({
      queryFn: async ({ competitionId, page, size = 25, search, sort, direction }, { signal }) => {
        try {
          const query = new URLSearchParams({ page: String(page), size: String(size), search, sort, direction })
          const result = await client.get({
            url: `/api/v1/competitions/${competitionId}/results/page?${query}`,
            signal,
            cache: "no-store",
            throwOnError: true,
          })
          return { data: result.data as PagedList<RankedBeerResult> }
        } catch (failure) {
          return { error: queryError(failure) }
        }
      },
      keepUnusedDataFor: 0,
      providesTags: (_result, _error, { competitionId }) => [{ type: "CompetitionRanking", id: competitionId }],
    }),
    competitionRoundResultsPage: build.query<
      PagedList<RankedBeerResult>,
      { competitionId: string; roundId: string; page: number; size: number; search: string; sort: string; direction: "asc" | "desc" }
    >({
      queryFn: async ({ competitionId, roundId, page, size, search, sort, direction }, { signal }) => {
        try {
          const query = new URLSearchParams({ page: String(page), size: String(size), search, sort, direction })
          const result = await client.get({
            url: `/api/v1/competitions/${competitionId}/results/rounds/${roundId}/page?${query}`,
            signal,
            cache: "no-store",
            throwOnError: true,
          })
          return { data: result.data as PagedList<RankedBeerResult> }
        } catch (failure) { return { error: queryError(failure) }
        }
      },
      keepUnusedDataFor: 0,
      providesTags: (_result, _error, { competitionId }) => [{ type: "CompetitionRanking", id: competitionId }],
    }),
  }),
})

export const { useCompetitionResultsQuery, useCompetitionResultsPageQuery, useCompetitionRoundResultsPageQuery, useCompetitionResultsPreviewQuery } =
  resultsApi

export const invalidateRanking = (id: string) => resultsApi.util.invalidateTags([{ type: "CompetitionRanking", id }])
