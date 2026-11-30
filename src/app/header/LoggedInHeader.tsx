import { FC } from "react"
import { NavLink } from "react-router"

import { paths } from "@/app/paths"
import { t } from "@/i18n/messages"

interface Props {
  linkClass: string
  onNavigate: () => void
  isAdmin: boolean
  logoutDisabled: boolean
  onLogout: () => void
}
const LoggedInHeader: FC<Props> = ({ linkClass, isAdmin, logoutDisabled, onLogout, onNavigate }) => {
  return (
    <>
      <div className="grid min-w-0">
        <NavLink to={paths.competitions} className={linkClass} onClick={onNavigate}>
          {t("competitions")}
        </NavLink>
        <NavLink to={paths.styleGuidelines} className={linkClass} onClick={onNavigate}>
          {t("styleGuidelines")}
        </NavLink>
        {isAdmin && (
          <NavLink to={paths.adminUsers} className={linkClass} onClick={onNavigate}>
            {t("userAdministration")}
          </NavLink>
        )}
      </div>
      <div className="grid min-w-0 border-t border-line-subtle pt-1">
        <NavLink to={paths.account} className={linkClass} onClick={onNavigate}>
          {t("myAccount")}
        </NavLink>
        <button
          type="button"
          className="site-nav-link min-h-11 rounded-sm px-3 text-left text-sm font-semibold text-accent-strong hover:bg-surface-highlight"
          aria-busy={logoutDisabled}
          disabled={logoutDisabled}
          onClick={onLogout}
        >
          {t("signOut")}
        </button>
      </div>
    </>
  )
}
export { LoggedInHeader }
