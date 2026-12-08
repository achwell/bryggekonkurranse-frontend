import { getLocale } from "@/i18n/language"
import { t } from "@/i18n/messages"
import { dangerButton, secondaryButton } from "@/shared/buttonStyles"
import { DisqualificationNotice } from "@/shared/DisqualificationNotice"
import { stageLabels } from "@/shared/judgingStage"
import type { JudgingEntry, JudgingWorkspace, OrganizerAssignment } from "@/types"

import { JudgingStyle, ReviewSummary, sampleCode } from "./JudgingDetails"
import { findRoundSite, judgeDisplayName } from "./judgingWorkspace"
import type { OrganizerEditorState } from "./OrganizerJudgingEditorTypes"

export const JudgingRounds = ({
  workspace,
  setEditor,
}: {
  workspace: JudgingWorkspace
  setEditor: (editor: OrganizerEditorState) => void
}) => {
  const assignments = (entry: JudgingEntry, list: OrganizerAssignment[], editable: boolean) => {
    if (!list.length) return <p className="text-sm">{t("noJudgesAssigned")}</p>
    return (
      <ul className="divide-y divide-surface-highlight border-t border-surface-highlight">
        {list.map((assignment) => {
          let summary = <ReviewSummary review={assignment.review} />
          if (assignment.ineligible) {
            summary = <p className="error">{t("ineligibleThisReviewDoesNotCountTowardTheResults")}</p>
          }
          return (
            <li key={assignment.id} className="flex flex-wrap items-start justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="font-semibold">{judgeDisplayName(assignment.judge)}</p>
                {summary}
              </div>
              {editable && (
                <button
                  type="button"
                  className={dangerButton}
                  onClick={() => setEditor({ kind: "remove", entry, assignment })}
                >
                  {t("removeAssignment")}
                </button>
              )}
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="font-semibold">{t("rounds")}</h4>
        {workspace.entries.some((entry) => !entry.disqualificationComment) &&
          !!workspace.sites.length &&
          !workspace.rounds.some((round) => round.stage === "OVERALL_FINAL") && (
            <button className={secondaryButton} type="button" onClick={() => setEditor({ kind: "round" })}>
              {t("createRound")}
            </button>
          )}
      </div>
      {workspace.rounds.length === 0 && <p>{t("noRoundsHaveBeenCreatedYet")}</p>}
      {workspace.rounds.map((round) => {
        const site = findRoundSite(workspace, round.siteId)
        const participants = workspace.entries.filter((entry) => round.entryIds.includes(entry.id))
        const panel = round.panelJudgeIds ?? []
        const panelName = workspace.panels.find((item) => item.id === round.panelId)?.name
        const panelNames = panel.flatMap((id) => {
          const judge = workspace.judges.find((item) => item.id === id)
          return judge ? [judgeDisplayName(judge)] : []
        })
        return (
          <details
            key={round.id}
            className="rounded-xl border border-line-subtle bg-white p-3"
            open={round.closed ? undefined : true}
          >
            <summary className="cursor-pointer font-semibold">
              {round.name} · {stageLabels[round.stage]} · {round.closed ? t("closed") : t("open")}
            </summary>
            <div className="mt-3 grid gap-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <p>{site?.name}</p>
                  {(panelName || panelNames.length > 0) && (
                    <p>{[panelName ?? t("judgingPanel"), panelNames.join(", ")].filter(Boolean).join(" · ")}</p>
                  )}
                </div>
                {!round.closed && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      className={secondaryButton}
                      type="button"
                      onClick={() => setEditor({ kind: "panel", round })}
                    >
                      {t(panel.length ? "changeJudgingPanel" : "assignJudgingPanel")}
                    </button>
                    <button
                      className={secondaryButton}
                      type="button"
                      onClick={() => setEditor({ kind: "close", round })}
                    >
                      {t("closeRound")}
                    </button>
                    {!participants.some((entry) =>
                      entry.assignments.some((item) => item.round?.id === round.id && item.review),
                    ) && (
                      <button
                        className={dangerButton}
                        type="button"
                        onClick={() => setEditor({ kind: "deleteRound", round })}
                      >
                        {t("deleteRound")}
                      </button>
                    )}
                  </div>
                )}
              </div>
              {participants.map((entry) => {
                const reviews = entry.assignments.filter((assignment) => assignment.round?.id === round.id)
                const completed = reviews.flatMap((assignment) =>
                  assignment.review && !assignment.ineligible ? [assignment.review.score] : [],
                )
                return (
                  <div key={entry.id} className="grid gap-2 border-t border-surface-highlight pt-2">
                    <div>
                      <p className="font-semibold">
                        {t("entrySample", { entry: entry.name, code: sampleCode(entry.id) })}
                      </p>
                      <JudgingStyle style={entry.style} />
                      {entry.disqualificationComment && (
                        <DisqualificationNotice comment={entry.disqualificationComment} />
                      )}
                      {completed.length > 0 && (
                        <p className="text-sm">
                          {t("roundAverageValue", {
                            average: new Intl.NumberFormat(getLocale(), {
                              maximumFractionDigits: 2,
                            }).format(completed.reduce((a, b) => a + b, 0) / completed.length),
                          })}
                        </p>
                      )}
                    </div>
                    {assignments(entry, reviews, !round.closed && !round.panelManaged)}
                  </div>
                )
              })}
            </div>
          </details>
        )
      })}
      {workspace.entries.some((entry) => entry.assignments.some((assignment) => !assignment.round)) && (
        <details className="rounded-xl border border-line-subtle bg-white p-3">
          <summary className="cursor-pointer font-semibold">{t("previousReviewsWithoutARound")}</summary>
          {workspace.entries.map((entry) => {
            const previous = entry.assignments.filter((assignment) => !assignment.round)
            return (
              previous.length > 0 && (
                <div className="mt-3" key={entry.id}>
                  <p className="font-semibold">{entry.name}</p>
                  {assignments(entry, previous, true)}
                </div>
              )
            )
          })}
        </details>
      )}
    </>
  )
}
