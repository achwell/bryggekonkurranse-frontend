import { useSearchParams } from "react-router"

import type { Profile } from "@/types"
import { resolveSelectedOrganization, useSelectedOrganizationId } from "@/app/selectedOrganization"

import { useBeerEntriesQuery } from "./beerEntriesApi"
import { createCompetitionPageModel, type CompetitionPageModel } from "./competitionPageModel"
import { useCompetitionsPageQuery, useCompetitionByIdQuery } from "./competitionsApi"

export type { CompetitionPageModel } from "./competitionPageModel"
export type { CompetitionPageView } from "./competitionPageView"

export const useCompetitionPage = (profile: Profile, refreshSession: () => Promise<void>): CompetitionPageModel => {
  const [search] = useSearchParams()
  const requestedId = search.get("konkurranse")
  const requestedPage = Math.max(0, Number(search.get("side") ?? "1") - 1)
  const [sortColumn, sortDirection] = (search.get("sortering") ?? "name.asc").split(".")
  const selectedOrganizationId = useSelectedOrganizationId()
  const organizations = profile.organizations ?? []
  const activeOrganizationId = resolveSelectedOrganization(organizations, selectedOrganizationId)?.id
  const pageQuery = useCompetitionsPageQuery(
    {
      organizationId: activeOrganizationId,
      page: Number.isSafeInteger(requestedPage) ? requestedPage : 0,
      size: [10, 25, 50, 100].includes(Number(search.get("size"))) ? Number(search.get("size")) : 10,
      archived: search.get("arkiv") === "true",
      search: search.get("sok") ?? "",
      sort: sortColumn === "date" ? "date" : "name",
      direction: sortDirection === "desc" ? "desc" : "asc",
    },
    { skip: Boolean(requestedId) },
  )
  const selectedQuery = useCompetitionByIdQuery(requestedId ?? "", { skip: !requestedId })
  const selected = selectedQuery.data
  const selectedNotFound =
    typeof selectedQuery.error === "object" &&
    selectedQuery.error !== null &&
    "status" in selectedQuery.error &&
    selectedQuery.error.status === 404
  const competitions = requestedId
    ? selected
      ? [selected]
      : selectedQuery.isLoading || (selectedQuery.isError && !selectedNotFound)
        ? undefined
        : []
    : pageQuery.data?.items
  const query = requestedId ? selectedQuery : pageQuery
  const isBrewer = profile.roles.includes("BREWER")
  const ownEntriesQuery = useBeerEntriesQuery(selected?.id ?? "", { skip: !selected || !isBrewer })
  return createCompetitionPageModel({
    isLoading: query.isLoading,
    isError: requestedId ? Boolean(query.isError && !selectedNotFound) : query.isError,
    competitions,
    totalItems: requestedId ? Number(Boolean(selected)) : pageQuery.data?.totalItems,
    page: pageQuery.data?.page ?? 0,
    totalPages: pageQuery.data?.totalPages ?? 0,
    requestedId,
    ownEntryIds: ownEntriesQuery.currentData?.map(({ id }) => id),
    ownEntriesLoading: Boolean(selected && isBrewer && ownEntriesQuery.isLoading),
    refetch: query.refetch,
    profile,
    refreshSession,
  })
}
