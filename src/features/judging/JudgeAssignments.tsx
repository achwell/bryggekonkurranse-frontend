import clsx from "clsx"
import { useState } from "react"
import { Link } from "react-router"

import { AuthRequestError, disqualifyAssignedEntry, saveJudgeReview } from "@/api/client"
import { zJudgeQualification } from "@/api/generated/zod.gen"
import { paths } from "@/app/paths"
import { EntryMeasurementsDetails, EntryStyleFieldsDetails } from "@/features/competitions/EntrySubmittedDetails"
import { t } from "@/i18n/messages"
import { DisqualificationNotice } from "@/shared/DisqualificationNotice"
import { osloDateInputValue } from "@/shared/formatDate"
import { formatStyleCode } from "@/shared/formatStyleCode"
import { DateInput } from "@/shared/forms/DateInput"
import { EditDialog, InputError, inputBox, secondaryButton, textValue } from "@/shared/forms/EditDialog"
import { FieldLabel } from "@/shared/forms/FieldLabel"
import { stageLabels } from "@/shared/judgingStage"
import { LoadError } from "@/shared/LoadError"
import type { JudgeAssignment } from "@/types"

import { qualificationLabels } from "./judgeQualifications"
import { JudgeSheetFields, JudgeSheetGuide, readJudgeSheet } from "./JudgeSheet"
import { useJudgeAssignmentsQuery } from "./judgingApi"
import { JudgingStyle, ReviewSummary, sampleCode } from "./JudgingDetails"

type JudgeAssignmentsProps = {
  competitionId: string
  competitionName: string
  refreshSession: () => Promise<void>
}

export const JudgeAssignments = ({ competitionId, competitionName, refreshSession }: JudgeAssignmentsProps) => {
  const query = useJudgeAssignmentsQuery(competitionId)
  const [editing, setEditing] = useState<{ assignment: JudgeAssignment; date: string }>()
  const [disqualifying, setDisqualifying] = useState<JudgeAssignment>()
  const editor = editing?.assignment
  const [notice, setNotice] = useState("")

  const qualifications = editor?.judgeQualifications ?? []
  const savedQualification = editor?.review?.sheet?.assessment.qualification
  const selectedQualification =
    savedQualification && qualifications.includes(savedQualification) ? savedQualification : qualifications[0]
  const customFields = editor?.customFields ?? []
  const hasCustomFields = customFields.some(({ value }) => value)

  const save = async (assignment: JudgeAssignment, form: FormData) => {
    try {
      await saveJudgeReview({
        path: { competitionId, assignmentId: assignment.id },
        body: {
          ...(assignment.beverageType === "BEER"
            ? { sheet: readJudgeSheet(form) }
            : { score: Number(textValue(form, "score")) }),
          feedback: textValue(form, "feedback") || null,
          date: textValue(form, "date"),
        },
        throwOnError: true,
      })
    } catch (failure) {
      if (failure instanceof AuthRequestError) {
        if (failure.status === 401 || failure.status === 403) await refreshSession().catch(() => {})
        if (failure.status === 404) void query.refetch()
      }
      throw failure
    }
    await query.refetch()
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
      if (failure instanceof AuthRequestError) {
        if (failure.status === 401 || failure.status === 403) await refreshSession().catch(() => {})
        if (failure.status === 404) void query.refetch()
      }
      throw failure
    }
    await query.refetch()
    setNotice(t("entryDisqualified"))
  }

  return (
    <section className="grid gap-3 border-t border-harbor-200 pt-4" aria-label={t("myJudgingAssignments")}>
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
            <li key={assignment.id} className="grid gap-2 rounded-xl border border-harbor-200 bg-white p-3">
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
                  <button
                    type="button"
                    className={secondaryButton}
                    onClick={() =>
                      setEditing({
                        assignment,
                        date:
                          assignment.review?.date ?? assignment.review?.sheet?.date ?? osloDateInputValue(new Date()),
                      })
                    }
                  >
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
      {editing && editor && (
        <EditDialog
          title={t("judgingSheet")}
          ready={editor.beverageType !== "BEER" || qualifications.length > 0}
          wide={editor.beverageType === "BEER"}
          conflictMessage={t("theRoundIsClosedOrYouAreParticipatingIn")}
          onClose={() => setEditing(undefined)}
          onSubmit={(form) => save(editor, form)}
        >
          <div className={clsx({ "grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]": editor.beverageType === "BEER" })}>
            {editor.beverageType === "BEER" && <JudgeSheetGuide />}
            <div className="grid min-w-0 gap-4">
              <section
                aria-label={t("reviewInformation")}
                className="grid gap-3 rounded-xl border border-harbor-200 bg-harbor-50 p-3"
              >
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  {[
                    [t("competition"), competitionName],
                    [t("entryCode"), sampleCode(editor.entryId)],
                    [t("competitionCategory"), editor.style.categoryName],
                    [
                      editor.beverageType === "BEER" ? t("beerType") : t("styleLabel"),
                      `${formatStyleCode(editor.style.categoryNumber, editor.style.code)} · ${editor.style.name}`,
                    ],
                    [t("judge"), editor.judgeName],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="font-semibold">{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                <DateInput className="max-w-80" label={t("date")} name="date" required defaultValue={editing.date} />
                {editor.beverageType === "BEER" && (
                  <fieldset className="grid gap-2">
                    <legend className="mb-1 text-sm font-semibold">
                      <FieldLabel required>{t("judgeQualification")}</FieldLabel>
                    </legend>
                    <div className="flex flex-wrap gap-x-4 gap-y-2">
                      {zJudgeQualification.options.map((qualification) => {
                        const available = qualifications.includes(qualification)
                        return (
                          <label
                            key={qualification}
                            className="inline-flex! items-center gap-2 has-disabled:opacity-60"
                          >
                            <input
                              type="radio"
                              name="qualification"
                              value={qualification}
                              disabled={!available}
                              required={available}
                              defaultChecked={qualification === selectedQualification}
                              className="size-4! min-h-0! shrink-0 p-0!"
                            />
                            {qualificationLabels[qualification]}
                          </label>
                        )
                      })}
                    </div>
                    {qualifications.length === 0 && (
                      <p className="text-sm">
                        {t("selectAtLeastOneJudgeQualificationUnder")}{" "}
                        <Link className="underline" to={paths.account} onClick={() => setEditing(undefined)}>
                          {t("myAccount")}
                        </Link>{" "}
                        {t("beforeSavingTheJudgingSheet")}
                      </p>
                    )}
                  </fieldset>
                )}
              </section>
              {(editor.measurements || hasCustomFields) && (
                <section
                  className="grid gap-3 rounded-xl border border-harbor-200 bg-harbor-50 p-3"
                  aria-label={t("entryInformation")}
                >
                  {editor.measurements && (
                    <div>
                      <h3 className="font-semibold">
                        {editor.beverageType === "BEER" ? t("brewingDetails") : t("productionDetails")}
                      </h3>
                      <EntryMeasurementsDetails measurements={editor.measurements} />
                    </div>
                  )}
                  {hasCustomFields && (
                    <div>
                      <h3 className="font-semibold">{t("styleSpecificInformation")}</h3>
                      <EntryStyleFieldsDetails fields={customFields} />
                    </div>
                  )}
                </section>
              )}
              {editor.beverageType === "BEER" ? (
                <JudgeSheetFields
                  sheet={editor.review?.sheet}
                  styleProfile={editor.styleProfile}
                  styleProfileSource={editor.styleProfileSource}
                />
              ) : (
                <label className="max-w-48">
                  <FieldLabel required>{t("scoreRange", { maximum: 50 })}</FieldLabel>{" "}
                  <input
                    name="score"
                    type="number"
                    min="0"
                    max="50"
                    step="1"
                    required
                    defaultValue={editor.review?.score}
                  />
                </label>
              )}
              <label>
                {editor.beverageType === "BEER"
                  ? t("additionalFeedbackForTheBrewerGeneralAssessmentSuggestionsFor")
                  : t("feedback")}
                <textarea
                  name="feedback"
                  className={inputBox}
                  maxLength={8000}
                  rows={5}
                  defaultValue={editor.review?.feedback ?? ""}
                />
              </label>
            </div>
          </div>
        </EditDialog>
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
