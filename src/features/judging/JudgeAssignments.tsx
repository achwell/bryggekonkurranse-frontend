import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"

import { ApiRequestError, disqualifyAssignedEntry, saveJudgeReview } from "@/api/client"
import type { JudgeReviewWrite } from "@/api/generated/types.gen"
import { refreshSessionOnError } from "@/features/auth/sessionErrors"
import { invalidateJudgingChange } from "@/features/competitions/competitionChanges"
import { t } from "@/i18n/messages"
import { secondaryButton } from "@/shared/buttonStyles"
import { DisqualificationNotice } from "@/shared/DisqualificationNotice"
import { EditDialog, inputBox, InputError, textValue } from "@/shared/forms/EditDialog"
import { FieldLabel } from "@/shared/forms/FieldLabel"
import { stageLabels } from "@/shared/judgingStage"
import { LoadError } from "@/shared/LoadError"
import { parseSortDirection } from "@/shared/sortDirection"
import { ServerPagination } from "@/shared/tables/ServerPagination"
import { useDebouncedValue } from "@/shared/useDebouncedValue"
import type { JudgeAssignment } from "@/types"

import { JudgeReviewDialog } from "./JudgeReviewDialog"
import { useJudgeAssignmentsPageQuery } from "./judgingApi"
import { JudgingStyle, ReviewSummary, sampleCode } from "./JudgingDetails"

type JudgeAssignmentsProps = {
  competitionId: string
  competitionName: string
  refreshSession: () => Promise<void>
}

export const JudgeAssignments = ({ competitionId, competitionName, refreshSession }: JudgeAssignmentsProps) => {
  const queryClient = useQueryClient()
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(10)
  const [search, setSearch] = useState("")
  const debouncedSearch = useDebouncedValue(search)
  const [direction, setDirection] = useState<"asc" | "desc">("asc")
  const query = useJudgeAssignmentsPageQuery({ competitionId, page, size, search: debouncedSearch, direction })
  const [editing, setEditing] = useState<JudgeAssignment>()
  const [disqualifying, setDisqualifying] = useState<JudgeAssignment>()
  const [notice, setNotice] = useState("")
  const [retryingAssignments, setRetryingAssignments] = useState(false)

  const retryAssignments = async () => {
    setRetryingAssignments(true)
    try {
      await query.refetch()
    } finally {
      setRetryingAssignments(false)
    }
  }

  const save = async (assignment: JudgeAssignment, review: JudgeReviewWrite) => {
    try {
      await saveJudgeReview({
        path: { competitionId, assignmentId: assignment.id },
        body: review,
        throwOnError: true,
      })
    } catch (failure) {
      await refreshSessionOnError(failure, refreshSession)
      if (failure instanceof ApiRequestError) {
        if (failure.status === 404) void query.refetch()
      }
      throw failure
    }
    void invalidateJudgingChange(queryClient, competitionId)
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
      if (failure instanceof ApiRequestError) {
        if (failure.status === 404) void query.refetch()
      }
      throw failure
    }
    void invalidateJudgingChange(queryClient, competitionId, { entries: true })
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
            onClick={() => void query.refetch()}
          >
            {t("refreshAssignments")}
          </button>
        )}
      </div>
      {notice && <output className="notice">{notice}</output>}
      {query.isFetching && (
        <output role="status" aria-live="polite" className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="size-4 animate-spin rounded-full border-2 border-line-control border-t-malt-400"
          />
          {t("loadingJudgingAssignments")}
        </output>
      )}
      {(query.isError || retryingAssignments) && (
        <LoadError retry={() => void retryAssignments()} disabled={query.isFetching || retryingAssignments}>
          {t("couldNotLoadJudgingAssignments")}
        </LoadError>
      )}
      {query.data && (
        <div className="grid gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <label>
              {t("searchEntries")}{" "}
              <input
                type="search"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value)
                  setPage(0)
                }}
              />
            </label>
            <label>
              {t("name")}{" "}
              <select
                value={direction}
                onChange={(event) => {
                  const nextDirection = parseSortDirection(event.target.value)
                  if (nextDirection) {
                    setDirection(nextDirection)
                    setPage(0)
                  }
                }}
              >
                <option value="asc">↑</option>
                <option value="desc">↓</option>
              </select>
            </label>
            <span className="text-sm">{query.data.totalItems}</span>
          </div>
          {query.data.totalItems === 0 ? (
            <p>
              {debouncedSearch.trim()
                ? t("noAssignedEntriesMatchSearch")
                : t("youHaveNoAssignedEntriesInThisCompetition")}
            </p>
          ) : (
            <ul className="grid gap-3">
              {query.data.items.map((assignment) => (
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
          <ServerPagination page={page} totalPages={query.data.totalPages} size={size} onSizeChange={(nextSize) => { setSize(nextSize); setPage(0) }} onPageChange={setPage} />
        </div>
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
