import { useEffect, useState } from "react"
import { useSearchParams } from "react-router"

import { t } from "@/i18n/messages"
import { QueryStatus } from "@/shared/QueryStatus"
import type { Profile } from "@/types"

import { CompetitionPageContainer } from "./CompetitionPageContainer"
import { filterJudgeAssignmentCompetitions } from "./competitionPageModel"
import { useJudgeAssignmentCompetitionIdsQuery } from "./competitionsApi"
import { useCompetitionPage } from "./useCompetitionPage"
export const Competitions = ({
  profile,
  refreshSession,
  setCompetitionCount = () => undefined,
}: {
  profile: Profile
  refreshSession: () => Promise<void>
  setCompetitionCount?: (count: number | undefined) => void
}) => {
  const [notice, setNotice] = useState("")
  const [searchParams] = useSearchParams()
  const model = useCompetitionPage(profile, refreshSession)
  const competitionCount = model.status === "ready" ? model.totalItems : undefined
  useEffect(() => {
    setCompetitionCount(competitionCount)
    return () => setCompetitionCount(undefined)
  }, [competitionCount, setCompetitionCount])
  const isMobileJudgeTab = searchParams.get("mobil") === "dommer"
  const judgeAssignmentIds = useJudgeAssignmentCompetitionIdsQuery(isMobileJudgeTab)
  const visibleModel =
    isMobileJudgeTab && model.status === "ready"
      ? { ...model, competitions: filterJudgeAssignmentCompetitions(model.competitions, judgeAssignmentIds.data) }
      : model

  return (
    <>
      <h1 className="hidden sm:block">{t("competitions")}</h1>
      {notice && <output className="notice mb-3 block">{notice}</output>}
      {isMobileJudgeTab && (
        <QueryStatus
          isError={judgeAssignmentIds.isError}
          isFetching={judgeAssignmentIds.isFetching}
          retry={judgeAssignmentIds.refetch}
          loadingMessage={t("loadingJudgingAssignments")}
          className="mb-3"
        >
          {t("couldNotLoadJudgingAssignments")}
        </QueryStatus>
      )}
      <CompetitionPageContainer
        model={visibleModel}
        onNotice={setNotice}
        judgeAssignmentsError={isMobileJudgeTab && judgeAssignmentIds.isError}
      />
    </>
  )
}
