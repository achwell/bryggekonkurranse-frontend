import { getCompetitionOrganizers, listCompetitions } from "@/api/client"
import { authApi, queryError } from "@/features/auth/sessionApi"
import type { CompetitionDetails, CompetitionOrganizers } from "@/types"

export const { useCompetitionsQuery, useCompetitionOrganizersQuery } = authApi.injectEndpoints({
  endpoints: (build) => ({
    competitions: build.query<CompetitionDetails[], void>({
      queryFn: async (_arg, { signal }) => {
        try {
          const { data } = await listCompetitions({ cache: "no-store", signal, throwOnError: true })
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
  }),
})
