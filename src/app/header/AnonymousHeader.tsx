import { FC } from "react"
import { NavLink } from "react-router"

import { paths } from "@/app/paths"
import { t } from "@/i18n/messages"

interface Props {
  linkClass: string
}
const AnonymousHeader: FC<Props> = ({ linkClass }) => {
  return (
    <>
      <NavLink to={paths.login} className={linkClass}>
        {t("signIn")}
      </NavLink>
      <NavLink to={paths.registration} className={linkClass}>
        {t("createAccount")}
      </NavLink>
    </>
  )
}
export { AnonymousHeader }
