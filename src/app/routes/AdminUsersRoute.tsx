import { Navigate } from "react-router"

import { useRouteSession } from "@/app/Layout"
import { paths } from "@/app/paths"
import { AdminUsers } from "@/features/admin/AdminUsers"

export const Component = () => {
  const { profile, refreshSession } = useRouteSession()
  if (!profile) return <Navigate to={paths.login} replace />
  if (!profile.roles.includes("ADMIN")) return <Navigate to={paths.home} replace />

  return <AdminUsers currentUserId={profile.id} refreshSession={refreshSession} />
}
