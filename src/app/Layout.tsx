import clsx from "clsx"
import { Outlet, useLocation, useOutletContext } from "react-router"

import { Header } from "@/app/header/Header"
import { useLogoutMutation, useProfileQuery } from "@/features/auth/sessionApi"
import { t } from "@/i18n/messages"
import type { Profile } from "@/types"

import { paths } from "./paths"

type SessionContext = {
  profile: Profile | null
  checkingSession: boolean
  refreshSession: () => Promise<void>
}

export const useRouteSession = () => {
  return useOutletContext<SessionContext>()
}

export const Layout = () => {
  const { data: profile, isLoading, isFetching, isError, refetch } = useProfileQuery()

  const { pathname } = useLocation()
  const compactForm = [paths.login, paths.registration, paths.forgotPassword, paths.resetPassword].includes(pathname)
  const isAdmin = profile?.roles.includes("ADMIN") ?? false

  const [logout, { isLoading: loggingOut, isError: logoutFailed }] = useLogoutMutation()

  const refreshSession = async () => {
    await refetch().unwrap()
  }

  return (
    <div className="panel w-full min-w-0 rounded-3xl border border-harbor-100 bg-white p-4 shadow-xl shadow-harbor-950/8 sm:p-6 lg:p-8">
      <Header
        isAdmin={isAdmin}
        signedIn={profile === undefined ? undefined : profile !== null}
        logoutDisabled={isFetching || loggingOut}
        logoutFailed={logoutFailed}
        onLogout={() => logout()}
      />
      <main
        className={clsx({
          "mx-auto w-full": compactForm,
          "max-w-4xl": pathname === paths.registration,
          "max-w-lg": compactForm && pathname !== paths.registration,
        })}
      >
        {isLoading && <output className="block">{t("checkingYourSignIn")}</output>}
        {!isLoading && isError && (
          <p className="error" role="alert">
            {t("couldNotCheckYourSignIn")}
          </p>
        )}
        {!isLoading && !isError && (
          <Outlet
            context={
              {
                profile: profile ?? null,
                checkingSession: isFetching || loggingOut,
                refreshSession,
              } satisfies SessionContext
            }
          />
        )}
      </main>
    </div>
  )
}
