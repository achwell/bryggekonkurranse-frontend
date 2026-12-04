import { useRouteSession } from "@/app/Layout";
import { paths } from "@/app/paths";
import { AdminUsers } from "@/features/admin/AdminUsers";
import { t } from "@/i18n/messages";
import { Navigate } from "react-router";

import { StatusPage } from "./StatusPage";

export const Component = () => {
  const { profile, refreshSession } = useRouteSession()
  if (!profile) return <Navigate to={paths.login} replace />
  if (!profile.roles.includes("ADMIN")) {
    return <StatusPage title={t("forbiddenPageTitle")} message={t("forbiddenPageMessage")} />;
  }

  return <AdminUsers currentUserId={profile.id} refreshSession={refreshSession} />
}
