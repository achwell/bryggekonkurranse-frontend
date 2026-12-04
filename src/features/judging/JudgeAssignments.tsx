import { AuthRequestError, disqualifyAssignedEntry, saveJudgeReview } from "@/api/client";
import type { JudgeReviewWrite } from "@/api/generated/types.gen";
import { refreshSessionOnError } from "@/features/auth/sessionErrors";
import { invalidateJudgingChange } from "@/features/competitions/competitionChanges";
import { t } from "@/i18n/messages";
import { secondaryButton } from "@/shared/buttonStyles";
import { DisqualificationNotice } from "@/shared/DisqualificationNotice";
import { EditDialog, inputBox, InputError, textValue } from "@/shared/forms/EditDialog";
import { FieldLabel } from "@/shared/forms/FieldLabel";
import { stageLabels } from "@/shared/judgingStage";
import { LoadError } from "@/shared/LoadError";
import type { JudgeAssignment } from "@/types";
import { useState } from "react";
import { useDispatch } from "react-redux";

import { JudgeReviewDialog } from "./JudgeReviewDialog";
import { useJudgeAssignmentsQuery } from "./judgingApi";
import { JudgingStyle, ReviewSummary, sampleCode } from "./JudgingDetails";

type JudgeAssignmentsProps = {
  competitionId: string
  competitionName: string
  refreshSession: () => Promise<void>
}

export const JudgeAssignments = ({ competitionId, competitionName, refreshSession }: JudgeAssignmentsProps) => {
    const dispatch = useDispatch();
  const query = useJudgeAssignmentsQuery(competitionId)
  const [editing, setEditing] = useState<JudgeAssignment>()
  const [disqualifying, setDisqualifying] = useState<JudgeAssignment>()
  const [notice, setNotice] = useState("")

  const save = async (assignment: JudgeAssignment, review: JudgeReviewWrite) => {
    try {
      await saveJudgeReview({
        path: { competitionId, assignmentId: assignment.id },
        body: review,
        throwOnError: true,
      })
    } catch (failure) {
      await refreshSessionOnError(failure, refreshSession)
      if (failure instanceof AuthRequestError) {
        if (failure.status === 404) void query.refetch()
      }
      throw failure
    }
      dispatch(invalidateJudgingChange(competitionId, { ranking: true }));
    setNotice(t("reviewSaved"))
  }

  const disqualify = async (assignment: JudgeAssignment, form: FormData) => {
    const comment = textValue(form, "comment")
    if (!comment) throw new InputError(t("disqualificationCommentRequired"))
    try {
      await disqualifyAssignedEntry({
        path: { competitionId, assignmentId: assignment.id },
        body: { comment },
        throwOnError: true,
      })
    } catch (failure) {
      await refreshSessionOnError(failure, refreshSession)
      if (failure instanceof AuthRequestError) {
        if (failure.status === 404) void query.refetch()
      }
      throw failure
    }
      dispatch(invalidateJudgingChange(competitionId, { entries: true, ranking: true }));
    setNotice(t("entryDisqualified"))
  }

  return (
    <section className="grid gap-3 border-t border-line-subtle pt-4" aria-label={t("myJudgingAssignments")}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-serif text-xl">{t("myJudgingAssignments")}</h3>
        {query.data && (
          <button
            className={secondaryButton}
            type="button"
            aria-busy={query.isFetching}
            disabled={query.isFetching}
            onClick={query.refetch}
          >
            {t("refreshAssignments")}
          </button>
        )}
      </div>
      {notice && <output className="notice">{notice}</output>}
      {query.isLoading && <output>{t("loadingJudgingAssignments")}</output>}
      {query.isError && <LoadError retry={query.refetch}>{t("couldNotLoadJudgingAssignments")}</LoadError>}
      {query.data?.length === 0 && <p>{t("youHaveNoAssignedEntriesInThisCompetition")}</p>}
      {!!query.data?.length && (
        <ul className="grid gap-3">
          {query.data.map((assignment) => (
            <li key={assignment.id} className="grid gap-2 rounded-xl border border-line-subtle bg-white p-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h4 className="font-semibold">{t("sampleCode", { code: sampleCode(assignment.entryId) })}</h4>
                  <JudgingStyle style={assignment.style} />
                  {assignment.round && (
                    <p className="mt-1 text-sm">
                      {assignment.round.name} · {stageLabels[assignment.round.stage]} · {assignment.round.siteName}
                      {assignment.round.closed ? ` · ${t("closed")}` : ""}
                    </p>
                  )}
                </div>
                {!assignment.disqualificationComment && !assignment.round?.closed && (
                  <button type="button" className={secondaryButton} onClick={() => setEditing(assignment)}>
                    {assignment.review ? t("editReview") : t("reviewEntry")}
                  </button>
                )}
              </div>
              {assignment.disqualificationComment && (
                <DisqualificationNotice comment={assignment.disqualificationComment} />
              )}
              {!assignment.disqualificationComment && assignment.round && !assignment.round.closed && (
                <button type="button" className={secondaryButton} onClick={() => setDisqualifying(assignment)}>
                  {t("disqualifyEntry")}
                </button>
              )}
              <ReviewSummary review={assignment.review} />
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <JudgeReviewDialog
          assignment={editing}
          competitionName={competitionName}
          onClose={() => setEditing(undefined)}
          onSave={(review) => save(editing, review)}
        />
      )}
      {disqualifying && (
        <EditDialog
          title={t("disqualifyEntry")}
          submitLabel={t("disqualifyEntry")}
          destructive
          conflictMessage={t("disqualificationUnavailable")}
          onClose={() => setDisqualifying(undefined)}
          onSubmit={(form) => disqualify(disqualifying, form)}
        >
          <p>{t("sampleCode", { code: sampleCode(disqualifying.entryId) })}</p>
          <label>
            <FieldLabel required>{t("disqualificationComment")}</FieldLabel>
            <textarea name="comment" className={inputBox} maxLength={8000} required />
          </label>
        </EditDialog>
      )}
    </section>
  )
}
