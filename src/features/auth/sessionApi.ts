import type { FetchBaseQueryError } from "@reduxjs/toolkit/query"
import { createApi, fakeBaseQuery } from "@reduxjs/toolkit/query/react"

import { AuthRequestError, logout, profile } from "@/api/client"
import { t } from "@/i18n/messages"
import type { Profile } from "@/types"

export const queryError = (failure: unknown): FetchBaseQueryError => {
  if (failure instanceof AuthRequestError) {
    return { status: failure.status, data: null }
  }
  return { status: "FETCH_ERROR", error: t("couldNotReachTheApi") }
}

export const authApi = createApi({
  reducerPath: "authApi",
  baseQuery: fakeBaseQuery<FetchBaseQueryError>(),
  tagTypes: ["Session", "Competitions", "BeerEntries", "JudgingWorkspace", "JudgeAssignments", "CompetitionRanking"],
  endpoints: (build) => ({
    profile: build.query<Profile | null, void>({
      queryFn: async (_arg, { signal }) => {
        try {
          const { data } = await profile({ cache: "no-store", signal, throwOnError: true })
          return { data }
        } catch (failure) {
          const error = queryError(failure)
          return error.status === 401 ? { data: null } : { error }
        }
      },
      providesTags: ["Session"],
    }),
    logout: build.mutation<null, void>({
      queryFn: async (_arg, { signal }) => {
        try {
          await logout({ signal, throwOnError: true })
          return { data: null }
        } catch (failure) {
          return { error: queryError(failure) }
        }
      },
      invalidatesTags: (_data, error) => (error ? [] : ["Session"]),
    }),
  }),
})

export const { useProfileQuery, useLogoutMutation } = authApi
