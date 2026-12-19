import { getEntryStyleFields, listBeerEntries, listEntryStyles } from "@/api/client"
import { client } from "@/api/generated/client.gen"
import { authApi, queryError } from "@/features/auth/sessionApi"
import type { BeerEntryDetails, EntryFieldOptions, EntryStyleOption, PagedList } from "@/types"

const beerEntriesApi = authApi.injectEndpoints({
  endpoints: (build) => ({
    beerEntriesPage: build.query<
      PagedList<BeerEntryDetails>,
      {
        competitionId: string
        page: number
        size: number
        search: string
        direction: "asc" | "desc"
      }
    >({
      queryFn: async ({ competitionId, page, size, search, direction }, { signal }) => {
        try {
          const response = await client.get({
            url: "/api/v1/competitions/{competitionId}/entries/page",
            path: { competitionId },
            query: { page, size, sort: "name", direction, search },
            cache: "no-store",
            signal,
            throwOnError: true,
          })
          return { data: response.data as PagedList<BeerEntryDetails> }
        } catch (failure) {
          return { error: queryError(failure) }
        }
      },
      keepUnusedDataFor: 0,
      providesTags: (_result, _error, { competitionId }) => [{ type: "BeerEntries", id: competitionId }],
    }),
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

export const { useBeerEntriesQuery, useBeerEntriesPageQuery, useEntryStylesQuery, useEntryStyleFieldsQuery } =
  beerEntriesApi
