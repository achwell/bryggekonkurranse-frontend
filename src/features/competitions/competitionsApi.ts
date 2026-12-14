import { getCompetitionOrganizers, listCompetitions } from "@/api/client"
import { client } from "@/api/generated/client.gen"
import { authApi, queryError } from "@/features/auth/sessionApi"
import type { CompetitionDetails, CompetitionOrganizers } from "@/types"

export const { useCompetitionsQuery, useCompetitionOrganizersQuery, useJudgeAssignmentCompetitionIdsQuery } =
  authApi.injectEndpoints({
    endpoints: (build) => ({
      competitions: build.query<CompetitionDetails[], string | undefined>({
        queryFn: async (organizationId, { signal }) => {
          try {
            const { data } = await listCompetitions({
              query: organizationId ? { organizationId } : {},
              cache: "no-store",
              signal,
              throwOnError: true,
            })
            return { data }
          } catch (failure) {
            return { error: queryError(failure) }
          }
        },
        keepUnusedDataFor: 0,
        providesTags: ["Competitions"],
      }),
      competitionOrganizers: build.query<CompetitionOrganizers, string>({
        queryFn: async (id, { signal }) => {
          try {
            const { data } = await getCompetitionOrganizers({
              path: { id },
              cache: "no-store",
              signal,
              throwOnError: true,
            })
            return { data }
          } catch (failure) {
            return { error: queryError(failure) }
          }
        },
        keepUnusedDataFor: 0,
      }),
      judgeAssignmentCompetitionIds: build.query<string[], void>({
        queryFn: async (_arg, { signal }) => {
          try {
            const response = await client.get({
              url: "/api/v1/competitions/my-judge-assignments",
              signal,
              cache: "no-store",
              throwOnError: true,
            })
            return { data: response.data as string[] }
          } catch (failure) {
            return { error: queryError(failure) }
          }
        },
        keepUnusedDataFor: 0,
      }),
    }),
  })
