import { closeJudgingRound, createJudgingRound, deleteJudgingRound, disqualifyEntry, reinstateEntry, removeJudgeAssignment, updateJudgingSite } from "@/api/client";
import { t } from "@/i18n/messages";
import { EditDialog, inputBox, InputError, nameValue, textValue } from "@/shared/forms/EditDialog";
import { FieldLabel } from "@/shared/forms/FieldLabel";
import { CheckboxSelectionButtons } from "@/shared/forms/SelectionButtons";
import type { CompetitionDetails, CompetitionStyleVersion, JudgingEntry, JudgingRound, JudgingSite, JudgingWorkspace, OrganizerAssignment } from "@/types";

import { sampleCode } from "./JudgingDetails";
import { AssignJudgingPanelDialog, CreateJudgingPanelDialog } from "./JudgingPanelDialogs";
import { judgeDisplayName } from "./judgingWorkspace";
import { RoundEditor } from "./RoundEditor";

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
    save: (
        action: () => Promise<unknown>,
        message: string,
        changes?: {entries?: boolean; ranking?: boolean}
    ) => Promise<void>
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
                () =>
                    disqualifyEntry({
                  path: { ...path, entryId: editor.entry.id },
                  body: { comment },
                  throwOnError: true,
                    }),
              t("entryDisqualified"),
                { entries: true, ranking: true }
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
                () => reinstateEntry({ path: { ...path, entryId: editor.entry.id }, throwOnError: true }),
              t("entryReinstated"),
                { entries: true, ranking: true }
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
                { ranking: true }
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
        return <CreateJudgingPanelDialog competitionId={competitionId} workspace={workspace} close={close} save={save} />;
      case "panel":
      return (
          <AssignJudgingPanelDialog
              competitionId={competitionId}
              workspace={workspace}
              selectedRound={editor.round}
              close={close}
              save={save}
          />
      )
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
