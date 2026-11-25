import { useState } from "react"

import { AuthRequestError, publishCompetitionResults } from "@/api/client"
import type { OwnBeerResult } from "@/api/generated"
import { JudgeSheetSummary } from "@/features/judging/JudgeSheet"
import { t } from "@/i18n/messages"
import { formatDate, formatDateTime } from "@/shared/formatDate"
import { EditDialog, secondaryButton } from "@/shared/forms/EditDialog"
import { stageLabels } from "@/shared/judgingStage"

import { useCompetitionResultsPreviewQuery, useCompetitionResultsQuery } from "./resultsApi"
import { formatAverage, ResultTable } from "./ResultTable"

const Unscored = ({ count }: { count: number }) =>
  count > 0 && <p className="text-sm">{t(count === 1 ? "unscoredEntry" : "unscoredEntries", { count })}</p>

const ResultLoadError = ({ message, retry }: { message: string; retry: () => void }) => (
  <div className="flex flex-wrap items-center gap-3">
    <p className="error" role="alert">
      {message}
    </p>
    <button className={secondaryButton} type="button" onClick={retry}>
      {t("tryAgain")}
    </button>
  </div>
)

const MyResults = ({ results, competitionId }: { results: OwnBeerResult[]; competitionId: string }) => (
  <section className="grid gap-3" aria-label={t("myResults")}>
    <h4 className="font-serif text-lg">{t("myResults")}</h4>
    <ul className="grid gap-3">
      {results.map(({ result, reviews }) => (
        <li key={result.entryId} className="grid gap-3 rounded-xl border border-harbor-200 bg-white p-3">
          <div>
            <h5 className="font-semibold">{result.name}</h5>
            <p className="text-sm">
              {t("rankedResult", { rank: result.rank, average: formatAverage(result.averageScore) })}
              {result.judgingStage && ` · ${stageLabels[result.judgingStage]}`}
            </p>
          </div>
          {reviews.some(({ sheet }) => sheet != null) && (
            <a
              className={`${secondaryButton} justify-self-start`}
              href={`/api/v1/competitions/${competitionId}/results/${result.entryId}/judge-sheets.pdf`}
              download
            >
              {t("downloadJudgingSheetPdf")}
            </a>
          )}
          <ol className="grid gap-2 border-t border-harbor-100 pt-2">
            {reviews.map(({ score, feedback, roundName, sheet, date }, index) => (
              <li key={index} className="grid gap-1">
                <p className="text-sm font-semibold">
                  {roundName || t("numberedReview", { number: index + 1 })} ·{" "}
                  {t("scoreOutOfMaximum", { score, maximum: 50 })}
                </p>
                {sheet && <JudgeSheetSummary sheet={sheet} />}
                {!sheet && date && (
                  <p className="text-sm">
                    <time dateTime={date}>{formatDate(date)}</time>
                  </p>
                )}
                {feedback && <p className="text-sm break-words whitespace-pre-wrap">{feedback}</p>}
              </li>
            ))}
          </ol>
        </li>
      ))}
    </ul>
  </section>
)

type CompetitionResultsProps = {
  competitionId: string
  canPublish: boolean
  refreshSession: () => Promise<void>
}

export const CompetitionResults = ({ competitionId, canPublish, refreshSession }: CompetitionResultsProps) => {
  const published = useCompetitionResultsQuery(competitionId)
  const preview = useCompetitionResultsPreviewQuery(competitionId, { skip: !canPublish })
  const [confirm, setConfirm] = useState(false)
  const [notice, setNotice] = useState("")
  const result = published.data
  const draft = preview.data

  const publish = async () => {
    try {
      await publishCompetitionResults({ path: { competitionId }, throwOnError: true })
    } catch (failure) {
      if (failure instanceof AuthRequestError) {
        if (failure.status === 401 || failure.status === 403) await refreshSession().catch(() => {})
        if (failure.status === 409) void preview.refetch()
      }
      throw failure
    }
    await Promise.all([published.refetch(), preview.refetch()])
    setNotice(t("resultsPublished"))
  }

  return (
    <section className="grid gap-3 border-t border-harbor-200 pt-4" aria-label={t("results")}>
      <h3 className="font-serif text-xl">{t("results")}</h3>
      {notice && <output className="notice">{notice}</output>}
      {published.isLoading && <output>{t("loadingResults")}</output>}
      {published.isError && <ResultLoadError message={t("couldNotLoadResults")} retry={published.refetch} />}
      {result &&
        (result.publishedAt ? (
          <>
            <p className="text-sm">
              {t("published")} <time dateTime={result.publishedAt}>{formatDateTime(result.publishedAt)}</time>
            </p>
            {canPublish && result.hasJudgeSheets && (
              <a
                className={`${secondaryButton} justify-self-start`}
                href={`/api/v1/competitions/${competitionId}/results/judge-sheets.pdf`}
                download
              >
                {t("downloadAllJudgingSheetsPdf")}
              </a>
            )}
            <ResultTable results={result.results} caption={t("publishedResults")} />
            <Unscored count={result.unscoredEntries} />
            {result.myResults.length > 0 && <MyResults results={result.myResults} competitionId={competitionId} />}
          </>
        ) : (
          <p>{t("resultsHaveNotBeenPublishedYet")}</p>
        ))}
      {canPublish && (
        <div className="grid gap-3 rounded-xl border border-harbor-200 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-semibold">{t("preview")}</h4>
            {draft && (
              <button className={secondaryButton} type="button" onClick={preview.refetch} disabled={preview.isFetching}>
                {t("refreshPreview")}
              </button>
            )}
          </div>
          {preview.isLoading && <output>{t("loadingPreview")}</output>}
          {preview.isError && <ResultLoadError message={t("couldNotLoadThePreview")} retry={preview.refetch} />}
          {draft && (
            <>
              {draft.results.length ? (
                <ResultTable results={draft.results} caption={t("previewOfResults")} />
              ) : (
                <p>{t("noResultsAreReadyToBeRankedYet")}</p>
              )}
              <Unscored count={draft.unscoredEntries} />
              {draft.pendingReviews > 0 && (
                <p className="text-sm">
                  {t(draft.pendingReviews === 1 ? "remainingReview" : "remainingReviews", {
                    count: draft.pendingReviews,
                  })}
                </p>
              )}
              {draft.results.length > 0 && (
                <button
                  type="button"
                  className="primary w-auto! justify-self-start"
                  onClick={() => setConfirm(true)}
                  disabled={preview.isFetching || preview.isError}
                >
                  {result?.publishedAt ? t("republish") : t("publishResults")}
                </button>
              )}
            </>
          )}
        </div>
      )}
      {canPublish && confirm && (
        <EditDialog
          title={result?.publishedAt ? t("republish") : t("publishResults")}
          submitLabel={t("publish")}
          conflictMessage={t("atLeastOneReviewMustBeCompleteBeforeResults")}
          onClose={() => setConfirm(false)}
          onSubmit={publish}
        >
          <p>{t("theRankingsWillBeVisibleToSignedInUsers")}</p>
          {draft && draft.pendingReviews > 0 && <p>{t("someReviewsAreStillOutstandingPublishingWillIncludeThe")}</p>}
          {draft && <Unscored count={draft.unscoredEntries} />}
          {result?.publishedAt && <p>{t("theNewResultsWillReplaceTheCurrentlyPublishedResults")}</p>}
        </EditDialog>
      )}
    </section>
  )
}
