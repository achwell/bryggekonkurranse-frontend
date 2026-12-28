import { useRef } from "react"
import { useSearchParams } from "react-router"

import { ApiRequestError } from "@/api/client"
import { resolveSelectedOrganization, useSelectedOrganizationId } from "@/app/selectedOrganization"
import { useDebouncedValue } from "@/shared/useDebouncedValue"
import type { Profile } from "@/types"

import { useBeerEntriesQuery } from "./beerEntriesApi"
import { createCompetitionPageModel, type CompetitionPageModel } from "./competitionPageModel"
import { useCompetitionsPageQuery, useCompetitionByIdQuery } from "./competitionsApi"

export type { CompetitionPageModel } from "./competitionPageModel"
export type { CompetitionPageView } from "./competitionPageView"

export const useCompetitionPage = (profile: Profile, refreshSession: () => Promise<void>): CompetitionPageModel => {
  const [search] = useSearchParams()
  const competitionSearch = search.get("sok") ?? ""
  const debouncedCompetitionSearch = useDebouncedValue(competitionSearch)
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
      search: debouncedCompetitionSearch,
      sort: sortColumn === "date" ? "date" : "name",
      direction: sortDirection === "desc" ? "desc" : "asc",
    },
    !requestedId,
  )
  const lastCompetitionPage = useRef(pageQuery.data)
  if (pageQuery.data && !pageQuery.isError) lastCompetitionPage.current = pageQuery.data
  const pageData = pageQuery.data ?? (pageQuery.isError ? lastCompetitionPage.current : undefined)
  const selectedQuery = useCompetitionByIdQuery(requestedId ?? "", Boolean(requestedId))
  const selected = selectedQuery.data
  const selectedNotFound = selectedQuery.error instanceof ApiRequestError && selectedQuery.error.status === 404
  const competitions = requestedId
    ? selected
      ? [selected]
      : selectedQuery.isLoading || (selectedQuery.isError && !selectedNotFound)
        ? undefined
        : []
    : pageData?.items
  const query = requestedId ? selectedQuery : pageQuery
  const isBrewer = profile.roles.includes("BREWER")
  const ownEntriesQuery = useBeerEntriesQuery(selected?.id ?? "", Boolean(selected && isBrewer))
  return createCompetitionPageModel({
    isLoading: query.isLoading,
    isError: requestedId ? Boolean(query.isError && !selectedNotFound) : Boolean(pageQuery.isError && !pageData),
    listIsError: !requestedId && pageQuery.isError,
    competitions,
    totalItems: requestedId ? Number(Boolean(selected)) : pageData?.totalItems,
    page: pageData?.page ?? 0,
    totalPages: pageData?.totalPages ?? 0,
    isFetching: !requestedId && pageQuery.isFetching,
    requestedId,
    ownEntryIds: ownEntriesQuery.data?.map(({ id }) => id),
    ownEntriesLoading: Boolean(selected && isBrewer && ownEntriesQuery.isFetching),
    ownEntriesError: Boolean(selected && isBrewer && ownEntriesQuery.isError),
    retryOwnEntries: ownEntriesQuery.refetch,
    refetch: query.refetch,
    profile,
    refreshSession,
  })
}
