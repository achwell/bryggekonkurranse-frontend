import { useQuery, type QueryClient } from "@tanstack/react-query"

import { getEntryStyleFields, listBeerEntries, listBeerEntriesPage, listEntryStyles } from "@/api/client"
import type { BeerEntryDetails, EntryFieldOptions, EntryStyleOption } from "@/types"

type EntryStyleFieldsPath = { competitionId: string; styleId: string; entryId?: string }

type BeerEntriesPageParams = {
  competitionId: string
  page: number
  size: number
  search: string
  direction: "asc" | "desc"
}

export const beerEntryKeys = {
  all: ["beer-entries"] as const,
  competition: (competitionId: string) => [...beerEntryKeys.all, competitionId] as const,
  page: ({ competitionId, page, size, search, direction }: BeerEntriesPageParams) =>
    [...beerEntryKeys.competition(competitionId), { page, size, search, direction }] as const,
  own: (competitionId: string) => [...beerEntryKeys.competition(competitionId), "own"] as const,
}

export const invalidateBeerEntries = (queryClient: QueryClient, competitionId: string) =>
  queryClient.invalidateQueries({ queryKey: beerEntryKeys.competition(competitionId) })

export const useBeerEntriesQuery = (competitionId: string, enabled = true) =>
  useQuery({
    queryKey: beerEntryKeys.own(competitionId),
    enabled,
    queryFn: async ({ signal }): Promise<BeerEntryDetails[]> =>
      (
        await listBeerEntries({
          path: { competitionId },
          cache: "no-store",
          signal,
          throwOnError: true,
        })
      ).data,
  })

export const useBeerEntriesPageQuery = ({ competitionId, page, size, search, direction }: BeerEntriesPageParams) =>
  useQuery({
    queryKey: beerEntryKeys.page({ competitionId, page, size, search, direction }),
    queryFn: async ({ signal }) =>
      (
        await listBeerEntriesPage({
          path: { competitionId },
          query: { page, size, sort: "name", direction, search },
          cache: "no-store",
          signal,
          throwOnError: true,
        })
      ).data,
  })

export const entryStyleKeys = {
  all: ["entry-styles"] as const,
  list: (competitionId: string) => [...entryStyleKeys.all, competitionId] as const,
}

export const useEntryStylesQuery = (competitionId: string) =>
  useQuery({
    queryKey: entryStyleKeys.list(competitionId),
    queryFn: async ({ signal }): Promise<EntryStyleOption[]> =>
      (
        await listEntryStyles({
          path: { competitionId },
          cache: "no-store",
          signal,
          throwOnError: true,
        })
      ).data,
  })

export const entryStyleFieldKeys = {
  all: ["entry-style-fields"] as const,
  detail: ({ competitionId, styleId, entryId }: EntryStyleFieldsPath) =>
    [...entryStyleFieldKeys.all, competitionId, styleId, entryId ?? null] as const,
}

export const useEntryStyleFieldsQuery = (path: EntryStyleFieldsPath | undefined) =>
  useQuery({
    queryKey: path ? entryStyleFieldKeys.detail(path) : [...entryStyleFieldKeys.all, null],
    enabled: Boolean(path),
    queryFn: async ({ signal }): Promise<EntryFieldOptions> => {
      const { competitionId, styleId, entryId } = path!
      return (
        await getEntryStyleFields({
          path: { competitionId, styleId },
          query: { entryId },
          cache: "no-store",
          signal,
          throwOnError: true,
        })
      ).data
    },
  })
