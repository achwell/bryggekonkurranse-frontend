import { t } from "@/i18n/messages"
import type { JudgingJudge, JudgingRound, JudgingWorkspace } from "@/types"

export const findRoundSite = (workspace: JudgingWorkspace, id: string) =>
  workspace.sites.find((site) => site.id === id) ?? workspace.historicalSites.find((site) => site.id === id)

export const availablePanelJudges = (workspace: JudgingWorkspace, round: JudgingRound) => {
  const site = findRoundSite(workspace, round.siteId)
  const entries = workspace.entries.filter(
    (entry) => round.entryIds.includes(entry.id) && !entry.disqualificationComment,
  )
  return workspace.judges.filter(
    (judge) =>
      site?.judgeIds.includes(judge.id) &&
      !round.ineligibleJudgeIds.includes(judge.id) &&
      entries.every((entry) => !entry.ineligibleJudgeIds.includes(judge.id)),
  )
}

export const judgeDisplayName = (judge: JudgingJudge): string =>
  judge.judgeNumber == null
    ? judge.name
    : t("judgeNameWithNumber", { name: judge.name, number: String(judge.judgeNumber).padStart(3, "0") })
