import { Navigate } from "react-router"

import { useRouteSession } from "@/app/Layout"
import { paths } from "@/app/paths"
import { AdminUsers } from "@/features/admin/AdminUsers"
import { t } from "@/i18n/messages"

import { StatusPage } from "./StatusPage"

export const Component = () => {
  const { profile, refreshSession } = useRouteSession()
  if (!profile) return <Navigate to={paths.login} replace />
  if (!profile.roles.includes("MASTER") && !profile.organizations.some((org) => org.roles.includes("ADMIN"))) {
    return <StatusPage statusCode={403} title={t("forbiddenPageTitle")} message={t("forbiddenPageMessage")} />
  }

  return (
    <AdminUsers
      currentUserId={profile.id}
      isMaster={profile.roles.includes("MASTER")}
      refreshSession={refreshSession}
      organizations={profile.organizations}
    />
  )
}
