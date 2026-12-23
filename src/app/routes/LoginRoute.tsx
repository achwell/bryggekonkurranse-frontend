import { Navigate, useLocation } from "react-router"

import { useRouteSession } from "@/app/Layout"
import { paths } from "@/app/paths"
import { SignIn } from "@/features/auth/SignIn"

export const Component = () => {
  const { profile, checkingSession, refreshSession } = useRouteSession()
  const { state } = useLocation()
  const message = typeof state?.message === "string" ? state.message : null

  return profile ? (
    <Navigate to={paths.competitions} replace />
  ) : (
    <SignIn checkingSession={checkingSession} refreshSession={refreshSession} message={message} />
  )
}
