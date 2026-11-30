import { FC } from "react"
import { NavLink } from "react-router"

import { paths } from "@/app/paths"
import { t } from "@/i18n/messages"

interface Props {
  linkClass: string
  isAdmin: boolean
  logoutDisabled: boolean
  onLogout: () => void
}
const LoggedInHeader: FC<Props> = ({ linkClass, isAdmin, logoutDisabled, onLogout }) => {
  return (
    <>
      <div className="flex shrink-0 gap-2">
        <NavLink to={paths.competitions} className={linkClass}>
          {t("competitions")}
        </NavLink>
        <NavLink to={paths.styleGuidelines} className={linkClass}>
          {t("styleGuidelines")}
        </NavLink>
        {isAdmin && (
          <NavLink to={paths.adminUsers} className={linkClass}>
            {t("userAdministration")}
          </NavLink>
        )}
      </div>
      <div className="ml-auto flex shrink-0 gap-2">
        <NavLink to={paths.account} className={linkClass}>
          {t("myAccount")}
        </NavLink>
        <button
          type="button"
          className="primary w-auto! shrink-0 whitespace-nowrap"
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
