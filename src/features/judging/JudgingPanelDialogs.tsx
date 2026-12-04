import { createJudgingPanel, updateJudgingPanel } from "@/api/client";
import { t } from "@/i18n/messages";
import { EditDialog, inputBox, InputError, nameValue, textValue } from "@/shared/forms/EditDialog";
import { FieldLabel } from "@/shared/forms/FieldLabel";
import { CheckboxSelectionButtons } from "@/shared/forms/SelectionButtons";
import type { JudgingRound, JudgingWorkspace } from "@/types";

import { availablePanelJudges, judgeDisplayName } from "./judgingWorkspace";

type PanelDialogProps = {
    competitionId: string
    workspace: JudgingWorkspace
    close: () => void
    save: (action: () => Promise<unknown>, message: string) => Promise<void>
}

export const CreateJudgingPanelDialog = ({ competitionId, workspace, close, save }: PanelDialogProps) => (
    <EditDialog
        title={t("createJudgingPanel")}
        ready={workspace.judges.length >= 2}
        onClose={close}
        conflictMessage={t("judgingPanelNameTaken")}
        onSubmit={(form) => {
            const name = nameValue(form, "name");
            const judgeIds = form.getAll("judgeId").map(String);
            if (judgeIds.length < 2) {throw new InputError(t("judgingPanelNeedsTwoJudges"));
}
            return save(
                () => createJudgingPanel({ path: { competitionId }, body: { name, judgeIds }, throwOnError: true }),
                t("judgingPanelCreated")
            );
        }}
    >
        <label>
            <FieldLabel required>{t("judgingPanelName")}</FieldLabel>
            <input name="name" maxLength={160} required />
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
);

export const AssignJudgingPanelDialog = ({
                                             competitionId,
                                             workspace,
                                             close,
                                             save,
                                             selectedRound
                                         }: PanelDialogProps & {selectedRound: JudgingRound}) => {
    const round = workspace.rounds.find((item) => item.id === selectedRound.id);
    const eligible = new Set(
        round && !round.closed ? availablePanelJudges(workspace, round).map((judge) => judge.id) : []
    );
    const choices = workspace.panels.filter((panel) => panel.judgeIds.every((id) => eligible.has(id)));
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
                            path: { competitionId, roundId: selectedRound.id },
                            body: { panelId: textValue(form, "panelId") },
                            throwOnError: true
                        }),
                    t("judgingPanelSaved")
                )
            }
        >
            <p>{selectedRound.name}</p>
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
    );
};
