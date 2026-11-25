import { Navigate } from "react-router"

import { useRouteSession } from "@/app/Layout"
import { paths } from "@/app/paths"
import { Account } from "@/features/account/Account"

export const Component = () => {
  const { profile, checkingSession, refreshSession } = useRouteSession()

  return profile ? (
    <Account profile={profile} checkingSession={checkingSession} refreshSession={refreshSession} />
  ) : (
    <Navigate to={paths.login} replace />
  )
}
