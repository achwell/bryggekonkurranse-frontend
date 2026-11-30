import { FC } from "react"
import { NavLink } from "react-router"

import { paths } from "@/app/paths"
import { t } from "@/i18n/messages"

interface Props {
  linkClass: string
  onNavigate: () => void
}
const AnonymousHeader: FC<Props> = ({ linkClass, onNavigate }) => {
  return (
    <>
      <NavLink to={paths.login} className={linkClass} onClick={onNavigate}>
        {t("signIn")}
      </NavLink>
      <NavLink to={paths.registration} className={linkClass} onClick={onNavigate}>
        {t("createAccount")}
      </NavLink>
    </>
  )
}
export { AnonymousHeader }
