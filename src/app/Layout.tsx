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
    <div className="min-h-dvh min-w-0">
      <Header
        isAdmin={isAdmin}
        signedIn={profile === undefined ? undefined : profile !== null}
        logoutDisabled={isFetching || loggingOut}
        logoutFailed={logoutFailed}
        onLogout={() => logout()}
      />
      <main
        className={clsx("mx-auto w-full min-w-0 px-4 py-7 sm:px-8 sm:py-10", compactForm ? "max-w-4xl" : "max-w-7xl")}
      >
        <div
          className={clsx({
            "mx-auto rounded-lg border border-line-subtle bg-white p-5 sm:p-8": compactForm,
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
        </div>
      </main>
    </div>
  )
}
