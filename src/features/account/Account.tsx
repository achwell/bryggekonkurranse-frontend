import type { FC } from "react"

import { ProfileForm } from "@/features/profile/ProfileForm"
import { t } from "@/i18n/messages"
import type { Profile } from "@/types"

import { ProfilePictureSettings } from "./ProfilePictureSettings"

const roleNames = {
  ADMIN: t("administrator"),
  ORGANIZER: t("organizer"),
  BREWER: t("brewer"),
  JUDGE: t("judge"),
  MASTER: t("masterRole"),
}

type AccountProps = {
  profile: Profile
  checkingSession: boolean
  refreshSession: () => Promise<void>
}

export const Account: FC<AccountProps> = ({ profile, checkingSession, refreshSession }) => {
  const judgeQualifications = profile.organizations.some((org) => org.roles.includes("JUDGE"))
    ? (profile.judgeQualifications ?? [])
    : undefined

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h1>{t("myAccount")}</h1>
        {profile.pictureUrl && (
          <img
            key={profile.pictureUrl}
            className="size-14 shrink-0 rounded-full object-cover"
            src={profile.pictureUrl}
            alt={t("profilePicture")}
            referrerPolicy="no-referrer"
            onError={(event) => {
              event.currentTarget.hidden = true
            }}
          />
        )}
      </div>
      <p className="account-name text-xl font-semibold wrap-break-word">{profile.name}</p>
      {profile.roles.length > 0 && (
        <p className="hint">
          {t("roles")} {profile.roles.map((role) => roleNames[role]).join(", ")}
        </p>
      )}
      <div className="mt-5 grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className="min-w-0" aria-label={t("profileInformation")}>
          <h2 className="mb-3 font-serif text-xl">{t("profileInformation")}</h2>
          {!profile.profileComplete && <p className="hint mb-3">{t("completeTheRequiredProfileFields")}</p>}
          <ProfileForm profile={profile.profile} judgeQualifications={judgeQualifications} onSaved={refreshSession} />
        </section>
        <ProfilePictureSettings
          source={profile.pictureSource}
          customAvailable={profile.customPictureAvailable}
          disabled={checkingSession}
          onSaved={refreshSession}
        />
      </div>
    </>
  )
}
