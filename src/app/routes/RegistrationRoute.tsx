import { Navigate, useNavigate } from "react-router"

import { useRouteSession } from "@/app/Layout"
import { paths } from "@/app/paths"
import { RegistrationForm } from "@/features/auth/RegistrationForm"
import { t } from "@/i18n/messages"

export const Component = () => {
  const navigate = useNavigate()
  const { profile } = useRouteSession()

  if (profile) return <Navigate to={paths.account} replace />

  return (
    <RegistrationForm
      onRegistered={() =>
        navigate(paths.login, {
          replace: true,
          state: { message: t("yourAccountHasBeenCreatedYouCanNowSign") },
        })
      }
      onCancel={() => navigate(paths.login)}
    />
  )
}
