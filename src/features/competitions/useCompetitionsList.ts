import { skipToken } from "@reduxjs/toolkit/query"

import { useRouteSession } from "@/app/Layout"

import { useCompetitionsQuery } from "./competitionsApi"

export const useCompetitionsList = (enabled = true) => {
  const { profile } = useRouteSession()
  const organizations = profile?.organizations ?? []
  const stored = typeof localStorage === "undefined" ? null : localStorage.getItem("selectedOrganizationId")
  const activeId = organizations.some((org) => org.id === stored) ? (stored ?? undefined) : organizations[0]?.id
  const query = useCompetitionsQuery(enabled ? activeId : skipToken)

  return {
    competitions: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  }
}
