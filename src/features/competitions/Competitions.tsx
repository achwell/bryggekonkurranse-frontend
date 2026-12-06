import { useState } from "react"

import { t } from "@/i18n/messages"
import type { Profile } from "@/types"

import { CompetitionPageContainer } from "./CompetitionPageContainer"
import { useCompetitionPage } from "./useCompetitionPage"
export const Competitions = ({
  profile,
  refreshSession,
}: {
  profile: Profile
  refreshSession: () => Promise<void>
}) => {
  const [notice, setNotice] = useState("")
  const model = useCompetitionPage(profile, refreshSession)

  return (
    <>
      <h1>{t("competitions")}</h1>
      {notice && <output className="notice mb-3 block">{notice}</output>}
      <CompetitionPageContainer model={model} onNotice={setNotice} />
    </>
  )
}
