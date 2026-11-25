import { useState } from "react"
import { useDispatch } from "react-redux"

import {
  assignJudge,
  AuthRequestError,
  closeJudgingRound,
  createJudgingRound,
  deleteJudgingRound,
  disqualifyEntry,
  reinstateEntry,
  removeJudgeAssignment,
  updateJudgingSite,
} from "@/api/client"
import type {
  CompetitionStyleVersion,
  CompetitionDetails,
  JudgingEntry,
  JudgingRound,
  JudgingSite,
  OrganizerAssignment,
} from "@/api/generated"
import { invalidateBeerEntries } from "@/features/competitions/beerEntriesApi"
import { invalidateRanking } from "@/features/results/resultsApi"
import { getLocale } from "@/i18n/language"
import { t } from "@/i18n/messages"
import { EditDialog, inputBox, InputError, nameValue, secondaryButton, textValue } from "@/shared/forms/EditDialog"
import { FieldLabel } from "@/shared/forms/FieldLabel"
import { stageLabels } from "@/shared/judgingStage"

import { useJudgingWorkspaceQuery } from "./judgingApi"
import { JudgingLoadError, JudgingStyle, ReviewSummary, sampleCode, siteLabel } from "./JudgingDetails"
import { RoundEditor } from "./RoundEditor"

type Editor =
  | { kind: "site"; site: JudgingSite }
  | { kind: "round" }
  | { kind: "close" | "deleteRound"; round: JudgingRound }
  | { kind: "assign"; entry: JudgingEntry; round: JudgingRound }
  | { kind: "remove"; entry: JudgingEntry; assignment: OrganizerAssignment }
  | { kind: "disqualify" | "reinstate"; entry: JudgingEntry }

export const OrganizerJudging = ({
  competitionId,
  versions,
  competition,
  refreshSession,
}: {
  competitionId: string
  versions: CompetitionStyleVersion[]
  competition: CompetitionDetails
  refreshSession: () => Promise<void>
}) => {
  const dispatch = useDispatch()
  const query = useJudgingWorkspaceQuery(competitionId)
  const [editor, setEditor] = useState<Editor>()
  const [siteId, setSiteId] = useState("")
  const [notice, setNotice] = useState("")
  const close = () => setEditor(undefined)
  const path = { competitionId }
  const workspace = query.data
  const selectedSite = workspace?.sites.find((site) => site.id === siteId) ?? workspace?.sites[0]

  const save = async (action: () => Promise<unknown>, message: string, updateRanking = false) => {
    try {
      await action()
    } catch (failure) {
      if (failure instanceof AuthRequestError) {
        if (failure.status === 401 || failure.status === 403) await refreshSession().catch(() => {})
        if ([404, 409, 422].includes(failure.status)) void query.refetch()
        if (failure.status === 422) throw new InputError(t("checkThatJudgesAndEntriesAreAvailableForThis"))
      }
      throw failure
    }
    await query.refetch()
    if (updateRanking) dispatch(invalidateRanking(competitionId))
    setNotice(message)
  }

  const findRoundSite = (id: string) =>
    workspace?.sites.find((site) => site.id === id) ?? workspace?.historicalSites.find((site) => site.id === id)

  const availableJudges = (entry: JudgingEntry, round: JudgingRound) => {
    const site = findRoundSite(round.siteId)
    return (workspace?.judges ?? []).filter(
      (judge) =>
        site?.judgeIds.includes(judge.id) &&
        !entry.ineligibleJudgeIds.includes(judge.id) &&
        !round.ineligibleJudgeIds.includes(judge.id) &&
        !entry.assignments.some((assignment) => assignment.round?.id === round.id && assignment.judge.id === judge.id),
    )
  }

  const assignments = (entry: JudgingEntry, list: OrganizerAssignment[], editable: boolean) =>
    list.length ? (
      <ul className="divide-y divide-harbor-100 border-t border-harbor-100">
        {list.map((assignment) => (
          <li key={assignment.id} className="flex flex-wrap items-start justify-between gap-3 py-2">
            <div className="min-w-0">
              <p className="font-semibold">{assignment.judge.name}</p>
              {assignment.ineligible ? (
                <p className="error">{t("ineligibleThisReviewDoesNotCountTowardTheResults")}</p>
              ) : (
                <ReviewSummary review={assignment.review} />
              )}
            </div>
            {editable && (
              <button
                type="button"
                className="error px-2 underline"
                onClick={() => setEditor({ kind: "remove", entry, assignment })}
              >
                {t("removeAssignment")}
              </button>
            )}
          </li>
        ))}
      </ul>
    ) : (
      <p className="text-sm">{t("noJudgesAssigned")}</p>
    )

  const renderEditor = () => {
    if (!editor || !workspace) return null
    switch (editor.kind) {
      case "site":
        return (
          <EditDialog
            title={t("editJudgingSite")}
            onClose={close}
            conflictMessage={t("aJudgeStillHasAnAssignmentInAnOpen")}
            onSubmit={(form) =>
              save(
                () =>
                  updateJudgingSite({
                    path: { ...path, siteId: editor.site.id },
                    body: { name: nameValue(form, "name"), judgeIds: form.getAll("judgeId").map(String) },
                    throwOnError: true,
                  }),
                t("judgingSiteUpdated"),
              )
            }
          >
            <label>
              <FieldLabel required>{t("judgingSiteName")}</FieldLabel>{" "}
              <input name="name" defaultValue={editor.site.name} maxLength={160} required />
            </label>
            <fieldset className="grid gap-2 rounded-lg border border-harbor-200 p-3">
              <legend className="px-1 font-semibold">{t("judgesAtThisSite")}</legend>
              {workspace.judges.map((judge) => (
                <label key={judge.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    name="judgeId"
                    value={judge.id}
                    defaultChecked={editor.site.judgeIds.includes(judge.id)}
                    className="size-4! min-h-0! shrink-0 p-0!"
                  />
                  {judge.name}
                </label>
              ))}
              {workspace.judges.length === 0 && <p>{t("noUsersHaveTheJudgeRole")}</p>}
            </fieldset>
          </EditDialog>
        )
      case "round":
        return (
          <RoundEditor
            workspace={workspace}
            versions={versions}
            competition={competition}
            onClose={close}
            onSave={(body) => save(() => createJudgingRound({ path, body, throwOnError: true }), t("roundCreated"))}
          />
        )
      case "disqualify":
        return (
          <EditDialog
            title={t("disqualifyEntry")}
            submitLabel={t("disqualifyEntry")}
            destructive
            onClose={close}
            conflictMessage={t("disqualificationLocked")}
            onSubmit={(form) => {
              const comment = textValue(form, "comment")
              if (!comment) throw new InputError(t("disqualificationCommentRequired"))
              return save(
                async () => {
                  await disqualifyEntry({
                    path: { ...path, entryId: editor.entry.id },
                    body: { comment },
                    throwOnError: true,
                  })
                  dispatch(invalidateBeerEntries(competitionId))
                },
                t("entryDisqualified"),
                true,
              )
            }}
          >
            <p>
              {editor.entry.name} · {sampleCode(editor.entry.id)}
            </p>
            <label>
              <FieldLabel required>{t("disqualificationComment")}</FieldLabel>
              <textarea
                name="comment"
                className={inputBox}
                maxLength={8000}
                required
                defaultValue={editor.entry.disqualificationComment ?? ""}
              />
            </label>
          </EditDialog>
        )
      case "reinstate":
        return (
          <EditDialog
            title={t("reinstateEntry")}
            submitLabel={t("reinstateEntry")}
            onClose={close}
            conflictMessage={t("disqualificationLocked")}
            onSubmit={() =>
              save(
                async () => {
                  await reinstateEntry({ path: { ...path, entryId: editor.entry.id }, throwOnError: true })
                  dispatch(invalidateBeerEntries(competitionId))
                },
                t("entryReinstated"),
                true,
              )
            }
          >
            <p>{t("reinstateEntryConfirmation", { entry: editor.entry.name })}</p>
          </EditDialog>
        )
      case "close":
        return (
          <EditDialog
            title={t("closeRound")}
            submitLabel={t("closeRound")}
            onClose={close}
            conflictMessage={t("everyEntryMustHaveAScoreAndAllAssignments")}
            onSubmit={() =>
              save(
                () =>
                  closeJudgingRound({
                    path: { ...path, roundId: editor.round.id },
                    throwOnError: true,
                  }),
                t("roundClosed"),
                true,
              )
            }
          >
            <p>
              {t("close")} <strong>{editor.round.name}</strong>
              {t("closeRoundConfirmationSuffix")}
            </p>
          </EditDialog>
        )
      case "deleteRound":
        return (
          <EditDialog
            title={t("deleteRound")}
            submitLabel={t("deleteRound")}
            destructive
            onClose={close}
            conflictMessage={t("onlyOpenRoundsWithoutRecordedScoresCanBeDeleted")}
            onSubmit={() =>
              save(
                () =>
                  deleteJudgingRound({
                    path: { ...path, roundId: editor.round.id },
                    throwOnError: true,
                  }),
                t("roundDeleted"),
              )
            }
          >
            <p>
              {t("delete")} <strong>{editor.round.name}</strong> {t("andRemoveTheJudgeAssignmentsInThisRound")}
            </p>
          </EditDialog>
        )
      case "assign": {
        const entry = workspace.entries.find((item) => item.id === editor.entry.id)
        const round = workspace.rounds.find((item) => item.id === editor.round.id)
        const choices = entry && round && !round.closed ? availableJudges(entry, round) : []
        return (
          <EditDialog
            title={t("assignJudge")}
            submitLabel={t("assign")}
            ready={choices.length > 0}
            onClose={close}
            conflictMessage={t("theJudgeIsParticipatingInACategoryBeingJudged")}
            onSubmit={(form) =>
              save(
                () =>
                  assignJudge({
                    path,
                    body: {
                      entryId: editor.entry.id,
                      roundId: editor.round.id,
                      judgeId: textValue(form, "judgeId"),
                    },
                    throwOnError: true,
                  }),
                t("judgeAssigned"),
              )
            }
          >
            <p>
              {editor.entry.name} · {editor.round.name}
            </p>
            <label>
              <FieldLabel required>{t("judge")}</FieldLabel>{" "}
              <select name="judgeId" className={inputBox} required defaultValue="">
                <option value="" disabled>
                  {t("selectAJudge")}
                </option>
                {choices.map((judge) => (
                  <option key={judge.id} value={judge.id}>
                    {judge.name}
                  </option>
                ))}
              </select>
            </label>
          </EditDialog>
        )
      }
      case "remove":
        return (
          <EditDialog
            title={t("removeAssignment")}
            submitLabel={t("removeAssignment")}
            destructive
            onClose={close}
            conflictMessage={t("anAssignmentCannotBeRemovedFromAClosedRound")}
            onSubmit={() =>
              save(
                () =>
                  removeJudgeAssignment({
                    path: { ...path, assignmentId: editor.assignment.id },
                    throwOnError: true,
                  }),
                t("assignmentRemoved"),
              )
            }
          >
            <p>
              {t("removeTheAssignmentFor")} <strong>{editor.assignment.judge.name}</strong> {t("for")}{" "}
              <strong>{editor.entry.name}</strong>?
            </p>
            {editor.assignment.review && <p>{t("thisJudgeSScoresAndFeedbackWillAlsoBe")}</p>}
          </EditDialog>
        )
    }
  }

  return (
    <section className="grid gap-4 border-t border-harbor-200 pt-4" aria-label={t("judgingPlan")}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-serif text-xl">{t("judgingPlan")}</h3>
        {workspace && (
          <button className={secondaryButton} type="button" onClick={query.refetch} disabled={query.isFetching}>
            {t("refreshJudgingPlan")}
          </button>
        )}
      </div>
      {notice && <output className="notice">{notice}</output>}
      {query.isLoading && <output>{t("loadingJudgingPlan")}</output>}
      {query.isError && <JudgingLoadError message={t("couldNotLoadTheJudgingPlan")} retry={query.refetch} />}
      {workspace && (
        <>
          {selectedSite ? (
            <div className="grid gap-2 rounded-xl border border-harbor-200 bg-white p-3">
              <label>
                {t("judgingSite")}{" "}
                <select
                  className={inputBox}
                  value={selectedSite.id}
                  onChange={(event) => setSiteId(event.target.value)}
                >
                  {workspace.sites.map((site) => (
                    <option key={site.id} value={site.id}>
                      {siteLabel(site, versions)}
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-sm">
                {workspace.judges
                  .filter((judge) => selectedSite.judgeIds.includes(judge.id))
                  .map((judge) => judge.name)
                  .join(", ") || t("noJudgesAssignedToThisJudgingSite")}
              </p>
              <button
                className={`${secondaryButton} justify-self-start`}
                type="button"
                onClick={() => setEditor({ kind: "site", site: selectedSite })}
              >
                {t("editJudgingSite")}
              </button>
            </div>
          ) : (
            <p>{t("judgingSitesAppearWhenACategoryHasEntries")}</p>
          )}
          <details className="rounded-xl border border-harbor-200 bg-white p-3">
            <summary className="cursor-pointer font-semibold">{t("allCompetitionEntries")}</summary>
            {workspace.entries.length === 0 ? (
              <p className="mt-3">{t("noCompetitionEntries")}</p>
            ) : (
              <ul className="mt-3 grid gap-2">
                {workspace.entries.map((entry) => (
                  <li key={entry.id} className="flex flex-wrap justify-between gap-2">
                    <div>
                      <p className="font-semibold">
                        {t("entrySample", { entry: entry.name, code: sampleCode(entry.id) })}
                      </p>
                      <JudgingStyle style={entry.style} />
                      {entry.disqualificationComment && (
                        <p className="error whitespace-pre-wrap">
                          {t("disqualified")}: {entry.disqualificationComment}
                        </p>
                      )}
                    </div>
                    {workspace.disqualificationAllowed && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          className={secondaryButton}
                          onClick={() => setEditor({ kind: "disqualify", entry })}
                        >
                          {entry.disqualificationComment ? t("editDisqualification") : t("disqualifyEntry")}
                        </button>
                        {entry.disqualificationComment && (
                          <button
                            type="button"
                            className={secondaryButton}
                            onClick={() => setEditor({ kind: "reinstate", entry })}
                          >
                            {t("reinstateEntry")}
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </details>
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
            const site = findRoundSite(round.siteId)
            const participants = workspace.entries.filter((entry) => round.entryIds.includes(entry.id))
            return (
              <details
                key={round.id}
                className="rounded-xl border border-harbor-200 bg-white p-3"
                open={round.closed ? undefined : true}
              >
                <summary className="cursor-pointer font-semibold">
                  {round.name} · {stageLabels[round.stage]} · {round.closed ? t("closed") : t("open")}
                </summary>
                <div className="mt-3 grid gap-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p>{site?.name}</p>
                    {!round.closed && (
                      <div className="flex flex-wrap gap-2">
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
                            className="error px-2 underline"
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
                      <div key={entry.id} className="grid gap-2 border-t border-harbor-100 pt-2">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold">
                              {t("entrySample", { entry: entry.name, code: sampleCode(entry.id) })}
                            </p>
                            <JudgingStyle style={entry.style} />
                            {entry.disqualificationComment && (
                              <p className="error whitespace-pre-wrap">
                                {t("disqualified")}: {entry.disqualificationComment}
                              </p>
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
                          {!round.closed && availableJudges(entry, round).length > 0 && (
                            <button
                              className={secondaryButton}
                              type="button"
                              onClick={() => setEditor({ kind: "assign", entry, round })}
                            >
                              {t("assignJudge")}
                            </button>
                          )}
                        </div>
                        {!round.closed &&
                          reviews.length === 0 &&
                          !!site?.judgeIds.length &&
                          availableJudges(entry, round).length === 0 && (
                            <p className="text-sm">{t("noEligibleJudgesAreAvailableAtThisJudgingSite")}</p>
                          )}
                        {assignments(entry, reviews, !round.closed)}
                      </div>
                    )
                  })}
                </div>
              </details>
            )
          })}
          {workspace.entries.some((entry) => entry.assignments.some((assignment) => !assignment.round)) && (
            <details className="rounded-xl border border-harbor-200 bg-white p-3">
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
      )}
      {renderEditor()}
    </section>
  )
}
