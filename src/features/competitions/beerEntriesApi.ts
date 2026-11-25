import { getEntryStyleFields, listBeerEntries, listEntryStyles } from "@/api/client"
import type { BeerEntryDetails, EntryFieldOptions, EntryStyleOption } from "@/api/generated"
import { authApi, queryError } from "@/features/auth/sessionApi"

const beerEntriesApi = authApi.enhanceEndpoints({ addTagTypes: ["BeerEntries"] }).injectEndpoints({
  endpoints: (build) => ({
    beerEntries: build.query<BeerEntryDetails[], string>({
      queryFn: async (competitionId, { signal }) => {
        try {
          const { data } = await listBeerEntries({
            path: { competitionId },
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
      providesTags: (_result, _error, id) => [{ type: "BeerEntries", id }],
    }),
    entryStyleFields: build.query<EntryFieldOptions, { competitionId: string; styleId: string; entryId?: string }>({
      queryFn: async ({ competitionId, styleId, entryId }, { signal }) => {
        try {
          const { data } = await getEntryStyleFields({
            path: { competitionId, styleId },
            query: { entryId },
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
    entryStyles: build.query<EntryStyleOption[], string>({
      queryFn: async (competitionId, { signal }) => {
        try {
          const { data } = await listEntryStyles({
            path: { competitionId },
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

export const { useBeerEntriesQuery, useEntryStylesQuery, useEntryStyleFieldsQuery } = beerEntriesApi
export const invalidateBeerEntries = (id: string) => beerEntriesApi.util.invalidateTags([{ type: "BeerEntries", id }])
