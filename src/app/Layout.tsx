import clsx from "clsx"
import { useCallback, useEffect, useState } from "react"
import { Outlet, useLocation, useOutletContext } from "react-router"

import { Header } from "@/app/header/Header"
import { MobileBottomNav } from "@/app/MobileBottomNav"
import { useLogoutMutation, useProfileQuery } from "@/features/auth/sessionApi"
import { t } from "@/i18n/messages"
import { secondaryButton } from "@/shared/buttonStyles"
import { useIsMobile } from "@/shared/useIsMobile"
import type { Profile } from "@/types"

import { clearSelectedOrganizationId, resolveSelectedOrganization, setSelectedOrganizationId, useSelectedOrganizationId } from "./selectedOrganization"
import { paths } from "./paths"

type SessionContext = {
  profile: Profile | null
  checkingSession: boolean
  refreshSession: () => Promise<void>
  setCompetitionCount: (count: number | undefined) => void
}

export const useRouteSession = () => {
  return useOutletContext<SessionContext>()
}

export const Layout = () => {
  const [competitionCountState, setCompetitionCountState] = useState<{ pathname: string; count: number | undefined }>()
  const { data: profile, isLoading, isFetching, isError, refetch } = useProfileQuery()
  const selectedOrganizationId = useSelectedOrganizationId()
  const activeOrganization = resolveSelectedOrganization(profile?.organizations ?? [], selectedOrganizationId)

  const { pathname, search, hash } = useLocation()
  const isMobile = useIsMobile()
  const compactForm = [
    paths.login,
    paths.registration,
    paths.createOrganization,
    paths.forgotPassword,
    paths.resetPassword,
  ].includes(pathname)
  const isAdmin =
    profile?.roles.includes("MASTER") || profile?.organizations.some((org) => org.roles.includes("ADMIN")) || false
  const isMaster = profile?.roles.includes("MASTER") ?? false

  const competitionCount = competitionCountState?.pathname === pathname ? competitionCountState.count : undefined
  const setCompetitionCount = useCallback(
    (count: number | undefined) => setCompetitionCountState({ pathname, count }),
    [pathname],
  )

  useEffect(() => {
    if (!profile) return
    if (
      !selectedOrganizationId ||
      !activeOrganization
    ) {
      if (activeOrganization) setSelectedOrganizationId(activeOrganization.id)
      else clearSelectedOrganizationId()
    }
  }, [activeOrganization, profile, selectedOrganizationId])

  const { mutateAsync: logout, isPending: loggingOut, isError: logoutFailed } = useLogoutMutation()

  const logoutAndClearSession = async () => {
    try {
      await logout()
    } catch {
      // The mutation state renders the error in the header.
    }
  }

  const refreshSession = async () => {
    const result = await refetch()
    if (result.isError) throw result.error
  }

  return (
    <div className="min-h-dvh min-w-0">
      <Header
        organizations={profile?.organizations ?? []}
        isAdmin={isAdmin}
        isMaster={isMaster}
        signedIn={profile === undefined ? undefined : profile !== null}
        logoutDisabled={isFetching || loggingOut}
        logoutFailed={logoutFailed}
        onLogout={() => void logoutAndClearSession()}
      />
      <main
        className={clsx("mx-auto w-full min-w-0 px-4 py-7 sm:px-8 sm:py-10", compactForm ? "max-w-4xl" : "max-w-7xl")}
      >
        <div
          className={clsx({
            "mx-auto rounded-lg border border-line-subtle bg-white p-5 sm:p-8": compactForm,
            "max-w-lg": compactForm && pathname !== paths.registration && pathname !== paths.createOrganization,
          })}
        >
          {isLoading && (
            <output className="flex items-center gap-3 py-2" aria-live="polite">
              <span
                aria-hidden="true"
                className="size-5 animate-spin rounded-full border-2 border-line-control border-t-malt-400"
              />
              {t("checkingYourSignIn")}
            </output>
          )}
          {!isLoading && isError && (
            <div className="flex flex-wrap items-center gap-3" role="alert">
              <p className="error">{t("couldNotCheckYourSignIn")}</p>
              <button className={secondaryButton} type="button" onClick={() => void refetch()} disabled={isFetching}>
                {t("tryAgain")}
              </button>
            </div>
          )}
          {!isLoading && !isError && (
            <Outlet
              context={
                {
                  profile: profile ?? null,
                  checkingSession: isFetching || loggingOut,
                  refreshSession,
                  setCompetitionCount,
                } satisfies SessionContext
              }
            />
          )}
        </div>
      </main>
      {isMobile && profile && (
        <MobileBottomNav
          profile={profile}
          pathname={pathname}
          search={search}
          hash={hash}
          competitionCount={competitionCount ?? 0}
        />
      )}
    </div>
  )
}
