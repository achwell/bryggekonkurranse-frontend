import { useSearchParams } from "react-router"

import type { Profile } from "@/types"

import { useBeerEntriesQuery } from "./beerEntriesApi"
import { createCompetitionPageModel, type CompetitionPageModel } from "./competitionPageModel"
import { useCompetitionsList } from "./useCompetitionsList"

export type { CompetitionPageModel } from "./competitionPageModel"
export type { CompetitionPageView } from "./competitionPageView"

export const useCompetitionPage = (profile: Profile, refreshSession: () => Promise<void>): CompetitionPageModel => {
  const [search] = useSearchParams()
  const query = useCompetitionsList()
  const requestedId = search.get("konkurranse")
  const selected = query.competitions?.find((competition) => competition.id === requestedId)
  const isBrewer = profile.roles.includes("BREWER")
  const ownEntriesQuery = useBeerEntriesQuery(selected?.id ?? "", { skip: !selected || !isBrewer })
  return createCompetitionPageModel({
    isLoading: query.isLoading,
    isError: query.isError,
    competitions: query.competitions,
    requestedId,
    ownEntryIds: ownEntriesQuery.currentData?.map(({ id }) => id),
    ownEntriesLoading: Boolean(selected && isBrewer && ownEntriesQuery.isLoading),
    refetch: query.refetch,
    profile,
    refreshSession,
  })
}
