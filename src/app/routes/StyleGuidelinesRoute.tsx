import { Navigate } from "react-router"

import { useRouteSession } from "@/app/Layout"
import { paths } from "@/app/paths"
import { StyleGuidelines } from "@/features/style-guidelines/StyleGuidelines"

export const Component = () => {
  const { profile, refreshSession } = useRouteSession()

  return profile ? (
    <StyleGuidelines
      isAdmin={profile.roles.includes("MASTER")}
      refreshSession={refreshSession}
    />
  ) : (
    <Navigate to={paths.login} replace />
  )
}
