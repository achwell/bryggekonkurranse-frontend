import type { JudgingEntry, JudgingRound, JudgingWorkspace } from "@/types"

export const findRoundSite = (workspace: JudgingWorkspace, id: string) =>
  workspace.sites.find((site) => site.id === id) ?? workspace.historicalSites.find((site) => site.id === id)

export const availableJudges = (workspace: JudgingWorkspace, entry: JudgingEntry, round: JudgingRound) => {
  const site = findRoundSite(workspace, round.siteId)
  return workspace.judges.filter(
    (judge) =>
      site?.judgeIds.includes(judge.id) &&
      !entry.ineligibleJudgeIds.includes(judge.id) &&
      !round.ineligibleJudgeIds.includes(judge.id) &&
      !entry.assignments.some((assignment) => assignment.round?.id === round.id && assignment.judge.id === judge.id),
  )
}
