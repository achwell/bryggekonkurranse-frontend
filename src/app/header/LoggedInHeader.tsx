import { FC } from "react"
import { NavLink, useLocation, useNavigate } from "react-router"

import { paths } from "@/app/paths"
import {
  resolveSelectedOrganization,
  setSelectedOrganizationId,
  useSelectedOrganizationId,
} from "@/app/selectedOrganization"
import { t } from "@/i18n/messages"

interface Props {
  organizations: { id: string; name: string; logoDataUrl?: string | null }[]
  linkClass: string
  onNavigate: () => void
  isAdmin: boolean
  isMaster: boolean
  logoutDisabled: boolean
  onLogout: () => void
}
const LoggedInHeader: FC<Props> = ({
  organizations = [],
  linkClass,
  isAdmin,
  isMaster,
  logoutDisabled,
  onLogout,
  onNavigate,
}) => {
  const activeId = resolveSelectedOrganization(organizations, useSelectedOrganizationId())?.id
  const navigate = useNavigate()
  const { pathname } = useLocation()
  return (
    <>
      <div className="grid min-w-0">
        {organizations.length > 1 && (
          <label className="px-3 py-2 text-sm">
            {t("organization")}
            <select
              className="mt-1 block w-full rounded border p-2"
              value={activeId ?? ""}
              onChange={(event) => {
                setSelectedOrganizationId(event.target.value)
                if (pathname === paths.competitions) navigate(paths.competitions, { replace: true })
              }}
            >
              {organizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
          </label>
        )}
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
        {isMaster && (
          <NavLink to={paths.adminOrganizations} className={linkClass} onClick={onNavigate}>
            {t("organizationAdministration")}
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
