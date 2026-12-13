import { Navigate, useLocation, useNavigate } from "react-router"

import { useRouteSession } from "@/app/Layout"
import { paths } from "@/app/paths"
import { RegistrationForm } from "@/features/auth/RegistrationForm"
import { t } from "@/i18n/messages"

export const Component = () => {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { profile } = useRouteSession()
  const organizationRegistration = pathname === paths.createOrganization

  if (profile) return <Navigate to={paths.account} replace />

  return (
    <RegistrationForm
      organizationRegistration={organizationRegistration}
      onRegistered={() =>
        navigate(paths.login, {
          replace: true,
          state: {
            message: t(
              organizationRegistration ? "organizationAndAdminCreatedSignIn" : "yourAccountHasBeenCreatedYouCanNowSign",
            ),
          },
        })
      }
      onCancel={() => navigate(paths.login)}
    />
  )
}
