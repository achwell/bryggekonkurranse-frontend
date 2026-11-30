import clsx from "clsx"
import { useState } from "react"

import { AuthRequestError, publishCompetitionResults } from "@/api/client"
import { JudgeSheetSummary } from "@/features/judging/JudgeSheet"
import { getLanguage } from "@/i18n/language"
import { t } from "@/i18n/messages"
import { formatDate, formatDateTime } from "@/shared/formatDate"
import { EditDialog, secondaryButton } from "@/shared/forms/EditDialog"
import { stageLabels } from "@/shared/judgingStage"
import { LoadError } from "@/shared/LoadError"
import type { OwnBeerResult } from "@/types"

import { useCompetitionResultsPreviewQuery, useCompetitionResultsQuery } from "./resultsApi"
import { formatAverage, ResultTable } from "./ResultTable"

const Unscored = ({ count }: { count: number }) =>
  count > 0 && <p className="text-sm">{t(count === 1 ? "unscoredEntry" : "unscoredEntries", { count })}</p>

const Reviews = ({
  results,
  competitionId,
  roundId,
  title = t("myResults"),
}: {
  results: OwnBeerResult[]
  competitionId: string
  roundId?: string
  title?: string
}) => (
  <section className="grid gap-3" aria-label={title}>
    <h4 className="font-serif text-lg">{title}</h4>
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
              className={clsx(secondaryButton, "justify-self-start")}
              href={`/api/v1/competitions/${competitionId}/results/${roundId ? `rounds/${roundId}/` : ""}${result.entryId}/judge-sheets.pdf?lang=${getLanguage()}`}
              download
            >
              {t("downloadJudgingSheetPdf")}
            </a>
          )}
          <ol className="grid gap-2 border-t border-harbor-100 pt-2">
            {reviews.map(({ score, feedback, roundName, sheet, date, judgeLabel }, index) => (
              <li key={index} className="grid gap-1">
                <p className="text-sm font-semibold">
                  {roundName || t("numberedReview", { number: index + 1 })} ·{" "}
                  {t("scoreOutOfMaximum", { score, maximum: 50 })}
                </p>
                {judgeLabel && <p className="text-sm">{judgeLabel}</p>}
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
  const closedRounds = result?.closedRounds ?? []
  const isOverall = (round: { stage?: string | null }) => round.stage === "OVERALL_FINAL"
  const closedCategoryRounds = closedRounds.filter((round) => !isOverall(round))
  const liveOverall = closedRounds.filter(isOverall)
  const draftOverall = draft?.rounds?.find(isOverall)
  const isPublishedOverall = (round: { id: string; name: string; stage?: string | null }) =>
    isOverall(round) ||
    (round.stage == null && liveOverall.some((live) => live.roundId === round.id || live.roundName === round.name))
  const publishedOverall = result?.publishedRounds?.find(isPublishedOverall)
  const overall = draftOverall ?? publishedOverall
  const overallName = overall?.name ?? liveOverall[0]?.roundName
  const overallId = liveOverall[0]?.roundId ?? overall?.id
  const overallResults = overall?.results ?? liveOverall[0]?.results
  const overallOwnReviews = liveOverall.flatMap((round) => round.myResults)
  const overallCategoryReviews = liveOverall.flatMap((round) => round.categoryReviews ?? [])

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
      {published.isError && <LoadError retry={published.refetch}>{t("couldNotLoadResults")}</LoadError>}
      {result &&
        (result.publishedAt ? (
          <>
            <p className="text-sm">
              {t("published")} <time dateTime={result.publishedAt}>{formatDateTime(result.publishedAt)}</time>
            </p>
            {canPublish && result.hasJudgeSheets && (
              <a
                className={clsx(secondaryButton, "justify-self-start")}
                href={`/api/v1/competitions/${competitionId}/results/judge-sheets.pdf?lang=${getLanguage()}`}
                download
              >
                {t("downloadAllJudgingSheetsPdf")}
              </a>
            )}
            {!draft &&
              result.publishedRounds
                ?.filter((round) => !isPublishedOverall(round))
                .map((round) => {
                  const caption = round.stage ? `${round.name} · ${stageLabels[round.stage]}` : round.name
                  return (
                    <details key={round.id} className="rounded-xl border border-harbor-200 bg-white p-3">
                      <summary className="cursor-pointer font-semibold">{caption}</summary>
                      <div className="mt-3">
                        <ResultTable results={round.results} caption={caption} />
                      </div>
                    </details>
                  )
                })}
            {!draft && !result.publishedRounds?.length && result.results.length > 0 && (
              <details className="rounded-xl border border-harbor-200 bg-white p-3">
                <summary className="cursor-pointer font-semibold">{t("publishedResults")}</summary>
                <div className="mt-3">
                  <ResultTable results={result.results} caption={t("publishedResults")} />
                </div>
              </details>
            )}
            {!draft && <Unscored count={result.unscoredEntries} />}
            {result.myResults.length > 0 && <Reviews results={result.myResults} competitionId={competitionId} />}
            {!!result.categoryReviews?.length && (
              <Reviews
                results={result.categoryReviews}
                competitionId={competitionId}
                title={t("otherCategoryReviews")}
              />
            )}
          </>
        ) : (
          !canPublish && !result.closedRounds?.length && <p>{t("resultsHaveNotBeenPublishedYet")}</p>
        ))}
      {closedCategoryRounds.length > 0 && (
        <section className="grid gap-3">
          <h4 className="font-serif text-lg">{t("closedRoundResults")}</h4>
          {closedCategoryRounds.map((round) => {
            const { style } = round.results[0]
            const caption = `${round.roundName} · ${style.categoryName} · ${style.guidelineName} ${style.versionLabel}`
            return (
              <details
                key={`${round.roundId}-${style.versionId}-${style.categoryNumber}`}
                className="rounded-xl border border-harbor-200 p-3"
              >
                <summary className="cursor-pointer font-semibold">{caption}</summary>
                <div className="mt-3 grid gap-3">
                  <ResultTable results={round.results} caption={caption} />
                  {round.myResults.length > 0 && (
                    <Reviews results={round.myResults} competitionId={competitionId} roundId={round.roundId} />
                  )}
                  {!!round.categoryReviews?.length && (
                    <Reviews
                      results={round.categoryReviews}
                      competitionId={competitionId}
                      roundId={round.roundId}
                      title={t("otherCategoryReviews")}
                    />
                  )}
                </div>
              </details>
            )
          })}
        </section>
      )}
      {canPublish && (
        <div className="grid gap-3">
          {draft && (
            <button
              className={clsx(secondaryButton, "justify-self-start")}
              type="button"
              onClick={preview.refetch}
              disabled={preview.isFetching}
            >
              {t("refreshResults")}
            </button>
          )}
          {preview.isLoading && !published.isLoading && <output>{t("loadingResults")}</output>}
          {preview.isError && <LoadError retry={preview.refetch}>{t("couldNotLoadResults")}</LoadError>}
          {draft && (
            <>
              {(draft.rounds ?? [])
                .filter((round) => !isOverall(round))
                .map((round) => {
                  const caption = `${round.name} · ${stageLabels[round.stage]} · ${t(round.closed ? "closed" : "open")}`
                  return (
                    <details
                      key={round.id}
                      className="rounded-xl border border-harbor-200 bg-white p-3"
                      open={round.closed ? undefined : true}
                    >
                      <summary className="cursor-pointer font-semibold">{caption}</summary>
                      <div className="mt-3 grid gap-3">
                        {round.results.length > 0 ? (
                          <ResultTable results={round.results} caption={caption} />
                        ) : (
                          <p>{t("noResultsAreReadyToBeRankedYet")}</p>
                        )}
                      </div>
                    </details>
                  )
                })}
              {!draft.rounds?.length && <p>{t("noRoundsHaveBeenCreatedYet")}</p>}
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
      {overallId && overallName && overallResults && (
        <details
          key={overallId}
          className="rounded-xl border border-harbor-200 bg-white p-3"
          open={draftOverall?.closed === false ? true : undefined}
        >
          <summary className="cursor-pointer font-semibold">{overallName}</summary>
          <div className="mt-3 grid gap-3">
            {overallResults.length > 0 ? (
              <ResultTable results={overallResults} caption={overallName} />
            ) : (
              <p>{t("noResultsAreReadyToBeRankedYet")}</p>
            )}
            {overallOwnReviews.length > 0 && (
              <Reviews results={overallOwnReviews} competitionId={competitionId} roundId={overallId} />
            )}
            {overallCategoryReviews.length > 0 && (
              <Reviews
                results={overallCategoryReviews}
                competitionId={competitionId}
                roundId={overallId}
                title={t("otherCategoryReviews")}
              />
            )}
          </div>
        </details>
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
