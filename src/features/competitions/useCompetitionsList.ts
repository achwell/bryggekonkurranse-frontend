import { useRouteSession } from "@/app/Layout"
import { resolveSelectedOrganization, useSelectedOrganizationId } from "@/app/selectedOrganization"

import { useCompetitionsQuery } from "./competitionsApi"

export const useCompetitionsList = (enabled = true) => {
  const { profile } = useRouteSession()
  const organizations = profile?.organizations ?? []
  const activeId = resolveSelectedOrganization(organizations, useSelectedOrganizationId())?.id
  const query = useCompetitionsQuery(activeId, enabled)

  return {
    competitions: query.data,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    refetch: query.refetch,
  }
}
