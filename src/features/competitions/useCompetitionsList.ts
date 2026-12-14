import { useRouteSession } from "@/app/Layout"

import { useCompetitionsQuery } from "./competitionsApi"

export const useCompetitionsList = () => {
  const { profile } = useRouteSession()
  const organizations = profile?.organizations ?? []
  const stored = typeof localStorage === "undefined" ? null : localStorage.getItem("selectedOrganizationId")
  const activeId = organizations.some((org) => org.id === stored) ? (stored ?? undefined) : organizations[0]?.id
  const query = useCompetitionsQuery(activeId)

  return {
    competitions: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  }
}
