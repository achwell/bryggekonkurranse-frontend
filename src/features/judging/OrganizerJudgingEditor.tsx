import { useDispatch } from "react-redux"

import {
  closeJudgingRound,
  createJudgingPanel,
  createJudgingRound,
  deleteJudgingRound,
  disqualifyEntry,
  reinstateEntry,
  removeJudgeAssignment,
  updateJudgingPanel,
  updateJudgingSite,
} from "@/api/client"
import { invalidateBeerEntries } from "@/features/competitions/beerEntriesApi"
import { t } from "@/i18n/messages"
import { EditDialog, inputBox, InputError, nameValue, textValue } from "@/shared/forms/EditDialog"
import { FieldLabel } from "@/shared/forms/FieldLabel"
import { CheckboxSelectionButtons } from "@/shared/forms/SelectionButtons"
import type {
  CompetitionDetails,
  CompetitionStyleVersion,
  JudgingEntry,
  JudgingRound,
  JudgingSite,
  JudgingWorkspace,
  OrganizerAssignment,
} from "@/types"

import { sampleCode } from "./JudgingDetails"
import { availablePanelJudges, judgeDisplayName } from "./judgingWorkspace"
import { RoundEditor } from "./RoundEditor"

export type OrganizerEditorState =
  | { kind: "site"; site: JudgingSite }
  | { kind: "round" }
  | { kind: "close" | "deleteRound"; round: JudgingRound }
  | { kind: "createPanel" }
  | { kind: "panel"; round: JudgingRound }
  | { kind: "remove"; entry: JudgingEntry; assignment: OrganizerAssignment }
  | { kind: "disqualify" | "reinstate"; entry: JudgingEntry }

type Props = {
  editor: OrganizerEditorState
  workspace: JudgingWorkspace
  competitionId: string
  competition: CompetitionDetails
  versions: CompetitionStyleVersion[]
  close: () => void
  save: (action: () => Promise<unknown>, message: string, updateRanking?: boolean) => Promise<void>
}

export const OrganizerJudgingEditor = ({
  editor,
  workspace,
  competitionId,
  competition,
  versions,
  close,
  save,
}: Props) => {
  const dispatch = useDispatch()
  const path = { competitionId }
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
          <fieldset className="grid gap-2 rounded-lg border border-line-subtle p-3">
            <legend className="px-1 font-semibold">{t("judgesAtThisSite")}</legend>
            {!!workspace.judges.length && <CheckboxSelectionButtons name="judgeId" />}
            {workspace.judges.map((judge) => (
              <label key={judge.id} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="judgeId"
                  value={judge.id}
                  defaultChecked={editor.site.judgeIds.includes(judge.id)}
                  className="size-4! min-h-0! shrink-0 p-0!"
                />
                {judgeDisplayName(judge)}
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
          conflictMessage={t(
            editor.round.panelJudgeIds == null
              ? "everyEntryMustHaveAScoreAndAllAssignments"
              : "judgingPanelReviewsRequired",
          )}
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
    case "createPanel":
      return (
        <EditDialog
          title={t("createJudgingPanel")}
          ready={workspace.judges.length >= 2}
          onClose={close}
          conflictMessage={t("judgingPanelNameTaken")}
          onSubmit={(form) => {
            const name = nameValue(form, "name")
            const judgeIds = form.getAll("judgeId").map(String)
            if (judgeIds.length < 2) throw new InputError(t("judgingPanelNeedsTwoJudges"))
            return save(
              () => createJudgingPanel({ path, body: { name, judgeIds }, throwOnError: true }),
              t("judgingPanelCreated"),
            )
          }}
        >
          <label>
            <FieldLabel required>{t("judgingPanelName")}</FieldLabel> <input name="name" maxLength={160} required />
          </label>
          <fieldset className="grid gap-2 rounded-lg border border-line-subtle p-3">
            <legend className="px-1 font-semibold">{t("judgingPanelMembers")}</legend>
            <p>{t("judgingPanelNeedsTwoJudges")}</p>
            {!!workspace.judges.length && <CheckboxSelectionButtons name="judgeId" />}
            {workspace.judges.map((judge) => (
              <label key={judge.id} className="flex items-center gap-2">
                <input type="checkbox" name="judgeId" value={judge.id} className="size-4! min-h-0! shrink-0 p-0!" />
                {judgeDisplayName(judge)}
              </label>
            ))}
          </fieldset>
        </EditDialog>
      )
    case "panel": {
      const round = workspace.rounds.find((item) => item.id === editor.round.id)
      const eligible = new Set(
        round && !round.closed ? availablePanelJudges(workspace, round).map((judge) => judge.id) : [],
      )
      const choices = workspace.panels.filter((panel) => panel.judgeIds.every((id) => eligible.has(id)))
      return (
        <EditDialog
          title={t(round?.panelJudgeIds?.length ? "changeJudgingPanel" : "assignJudgingPanel")}
          ready={choices.length > 0}
          onClose={close}
          conflictMessage={t("judgingPanelConflict")}
          onSubmit={(form) =>
            save(
              () =>
                updateJudgingPanel({
                  path: { ...path, roundId: editor.round.id },
                  body: { panelId: textValue(form, "panelId") },
                  throwOnError: true,
                }),
              t("judgingPanelSaved"),
            )
          }
        >
          <p>{editor.round.name}</p>
          {choices.length ? (
            <label>
              <FieldLabel required>{t("judgingPanel")}</FieldLabel>{" "}
              <select
                name="panelId"
                className={inputBox}
                required
                defaultValue={choices.some((panel) => panel.id === round?.panelId) ? (round?.panelId ?? "") : ""}
              >
                <option value="" disabled>
                  {t("selectJudgingPanel")}
                </option>
                {choices.map((panel) => (
                  <option key={panel.id} value={panel.id}>
                    {panel.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p>{t(workspace.panels.length ? "noEligibleJudgingPanels" : "createJudgingPanelFirst")}</p>
          )}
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
            {t("removeTheAssignmentFor")} <strong>{judgeDisplayName(editor.assignment.judge)}</strong> {t("for")}{" "}
            <strong>{editor.entry.name}</strong>?
          </p>
          {editor.assignment.review && <p>{t("thisJudgeSScoresAndFeedbackWillAlsoBe")}</p>}
        </EditDialog>
      )
  }
}
