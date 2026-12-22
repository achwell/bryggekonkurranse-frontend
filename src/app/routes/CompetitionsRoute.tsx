import { Navigate } from "react-router"

import { useRouteSession } from "@/app/Layout"
import { paths } from "@/app/paths"
import { Competitions } from "@/features/competitions/Competitions"

export const Component = () => {
  const { profile, refreshSession, setCompetitionCount } = useRouteSession()

  return profile ? (
    <Competitions profile={profile} refreshSession={refreshSession} setCompetitionCount={setCompetitionCount} />
  ) : (
    <Navigate to={paths.login} replace />
  )
}
