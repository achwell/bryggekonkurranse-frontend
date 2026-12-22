import { skipToken } from "@reduxjs/toolkit/query"

import { useRouteSession } from "@/app/Layout"
import { getSelectedOrganizationId, resolveSelectedOrganization } from "@/app/selectedOrganization"

import { useCompetitionsQuery } from "./competitionsApi"

export const useCompetitionsList = (enabled = true) => {
  const { profile } = useRouteSession()
  const organizations = profile?.organizations ?? []
  const activeId = resolveSelectedOrganization(organizations, getSelectedOrganizationId())?.id
  const query = useCompetitionsQuery(enabled ? activeId : skipToken)

  return {
    competitions: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  }
}
