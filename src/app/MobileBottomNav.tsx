import { Link } from "react-router"

import { t } from "@/i18n/messages"
import type { Profile } from "@/types"

import { paths } from "./paths"

export const MobileBottomNav = ({
  profile,
  pathname,
  search,
  hash,
  competitionCount,
}: {
  profile: Profile
  pathname: string
  search: string
  hash: string
  competitionCount: number
}) => (
  <nav
    className={`mobile-bottom-nav${profile.roles.includes("MASTER") || profile.organizations.some((org) => org.roles.includes("JUDGE")) ? " mobile-bottom-nav-judge" : ""}${profile.roles.includes("BREWER") ? " mobile-bottom-nav-brewer" : ""}`}
    aria-label={t("competitions")}
  >
    <Link
      to={paths.competitions}
      aria-current={pathname === paths.competitions && !search.includes("mobil=dommer") ? "page" : undefined}
    >
      <span aria-hidden="true">⌂</span>
      <small>{t("competitions")}</small>
    </Link>
    {competitionCount > 1 && (
      <Link
        to={`${paths.competitions}#all-competitions`}
        aria-current={hash === "#all-competitions" ? "page" : undefined}
      >
        <span aria-hidden="true">☷</span>
        <small>{t("allCompetitions")}</small>
      </Link>
    )}
    {(profile.roles.includes("MASTER") || profile.organizations.some((org) => org.roles.includes("JUDGE"))) && (
      <Link
        to={`${paths.competitions}?mobil=dommer`}
        aria-current={search.includes("mobil=dommer") ? "page" : undefined}
      >
        <span aria-hidden="true">✦</span>
        <small>{t("judge")}</small>
      </Link>
    )}
    {profile.roles.includes("BREWER") && (
      <Link
        to={`${paths.competitions}?mobil=brygger`}
        aria-current={search.includes("mobil=brygger") ? "page" : undefined}
      >
        <span aria-hidden="true">◉</span>
        <small>{t("brewer")}</small>
      </Link>
    )}
    <Link to={paths.account} aria-current={pathname === paths.account ? "page" : undefined}>
      <span aria-hidden="true">◯</span>
      <small>{t("myAccount")}</small>
    </Link>
  </nav>
)
