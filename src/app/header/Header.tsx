import clsx from "clsx"
import { FC } from "react"

import { AnonymousHeader } from "@/app/header/AnonymousHeader"
import { LoggedInHeader } from "@/app/header/LoggedInHeader"
import { getLanguage, setLanguage, type Language } from "@/i18n/language"
import { t } from "@/i18n/messages"

const LanguageFlag = ({ language }: { language: Language }) =>
  language === "nb" ? (
    <svg aria-hidden="true" className="h-5 w-7" viewBox="0 0 22 16">
      <path fill="#ba0c2f" d="M0 0h22v16H0z" />
      <path fill="#fff" d="M6 0h4v16H6zM0 6h22v4H0z" />
      <path fill="#00205b" d="M7 0h2v16H7zM0 7h22v2H0z" />
    </svg>
  ) : (
    <svg aria-hidden="true" className="h-5 w-7" viewBox="0 0 60 30">
      <path fill="#012169" d="M0 0h60v30H0z" />
      <path stroke="#fff" strokeWidth="6" d="M0 0l60 30M60 0L0 30" />
      <path fill="#c8102e" d="M0 0h4l26 13v2zM60 0v2L34 15h-4zM60 30h-4L30 17v-2zM0 30v-2l26-13h4z" />
      <path stroke="#fff" strokeWidth="10" d="M30 0v30M0 15h60" />
      <path stroke="#c8102e" strokeWidth="6" d="M30 0v30M0 15h60" />
    </svg>
  )

type Props = {
  isAdmin: boolean
  signedIn: boolean | undefined
  logoutDisabled: boolean
  logoutFailed: boolean
  onLogout: () => void
}

const Header: FC<Props> = ({ isAdmin, signedIn, logoutDisabled, logoutFailed, onLogout }: Props) => {
  const linkClass =
    "flex min-h-11 shrink-0 items-center justify-center rounded-lg border border-harbor-300 px-3 whitespace-nowrap font-semibold text-harbor-800 hover:bg-harbor-50"
  const language = getLanguage()

  return (
    <header>
      <nav aria-label={t("mainMenu")} className="flex items-center gap-2 overflow-x-auto p-1">
        {signedIn !== undefined &&
          (signedIn ? (
            <LoggedInHeader
              linkClass={linkClass}
              isAdmin={isAdmin}
              logoutDisabled={logoutDisabled}
              onLogout={onLogout}
            />
          ) : (
            <AnonymousHeader linkClass={linkClass} />
          ))}
        <fieldset
          aria-label={t("language")}
          className={clsx({ "ml-auto": !signedIn }, "flex shrink-0 items-center gap-2")}
        >
          {(["nb", "en"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-label={t(option === "nb" ? "norwegian" : "english")}
              aria-pressed={language === option}
              title={t(option === "nb" ? "norwegian" : "english")}
              className={clsx(
                "flex min-h-11 min-w-11 items-center justify-center rounded-lg border-2 hover:bg-harbor-50",
                {
                  "border-harbor-700 bg-harbor-100": language === option,
                  "border-transparent": language !== option,
                },
              )}
              onClick={() => {
                if (option === language) return
                setLanguage(option)
                window.location.reload()
              }}
            >
              <LanguageFlag language={option} />
            </button>
          ))}
        </fieldset>
      </nav>
      {signedIn && logoutFailed && (
        <p className="error mt-3" role="alert">
          {t("couldNotSignOutPleaseTryAgain")}
        </p>
      )}
    </header>
  )
}
export { Header }
