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

import { flightResults } from "./flightResults"
import { useCompetitionResultsPreviewQuery, useCompetitionResultsQuery } from "./resultsApi"
import { ResultTable } from "./ResultTable"

const Unscored = ({ count }: { count: number }) =>
  count > 0 && <p className="text-sm">{t(count === 1 ? "unscoredEntry" : "unscoredEntries", { count })}</p>

const EntryReviews = ({
  entryId,
  reviews,
  competitionId,
  roundId,
  publishedReviewRoundId,
}: {
  entryId: string
  reviews: OwnBeerResult["reviews"]
  competitionId: string
  roundId: string
  publishedReviewRoundId?: string
}) => (
  <div className="mt-3 grid gap-3">
    {reviews.some(({ sheet }) => sheet != null) && (
      <a
        className={clsx(secondaryButton, "justify-self-start")}
        href={`/api/v1/competitions/${competitionId}/results/${publishedReviewRoundId ? "" : `rounds/${roundId}/`}${entryId}/judge-sheets.pdf?${new URLSearchParams({ lang: getLanguage(), ...(publishedReviewRoundId && { roundId: publishedReviewRoundId }) })}`}
        download
      >
        {t("downloadJudgingSheetPdf")}
      </a>
    )}
    <ol className="grid gap-2 border-t border-harbor-100 pt-2">
      {reviews.map(({ score, feedback, sheet, date, judgeLabel }, index) => (
        <li key={index} className="grid gap-1">
          <p className="text-sm font-semibold">
            {judgeLabel || t("numberedReview", { number: index + 1 })} ·{" "}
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
  </div>
)

type CompetitionResultsProps = {
  competitionId: string
  canPublish: boolean
  ownEntryIds?: string[]
  refreshSession: () => Promise<void>
}

export const CompetitionResults = ({
  competitionId,
  canPublish,
  ownEntryIds = [],
  refreshSession,
}: CompetitionResultsProps) => {
  const published = useCompetitionResultsQuery(competitionId)
  const preview = useCompetitionResultsPreviewQuery(competitionId, { skip: !canPublish })
  const [flightOpenOverrides, setFlightOpenOverrides] = useState<Record<string, boolean>>({})
  const [expandedReviews, setExpandedReviews] = useState<Record<string, ReadonlySet<string>>>({})
  const [confirm, setConfirm] = useState(false)
  const [notice, setNotice] = useState("")
  const result = published.data
  const draft = preview.data
  const flights = flightResults(result, draft).map((flight) => {
    const rankedEntries = new Set(flight.results.map(({ entryId }) => entryId))
    const availableReviews = [...flight.categoryReviews, ...flight.myResults].filter(
      ({ result: entry, reviews }) => reviews.length > 0 && rankedEntries.has(entry.entryId),
    )
    return {
      ...flight,
      availableReviews,
      expanded: flightOpenOverrides[flight.id] ?? flight.open ?? false,
    }
  })
  const flightsWithReviews = flights.filter(({ availableReviews }) => availableReviews.length > 0)
  const setAllFlightsExpanded = (expanded: boolean) =>
    setFlightOpenOverrides(Object.fromEntries(flights.map(({ id }) => [id, expanded])))
  const showAllReviews = () => {
    setFlightOpenOverrides((overrides) => ({
      ...overrides,
      ...Object.fromEntries(flightsWithReviews.map(({ id }) => [id, true])),
    }))
    setExpandedReviews(
      Object.fromEntries(
        flightsWithReviews.map(({ id, availableReviews }) => [
          id,
          new Set(availableReviews.map(({ result: entry }) => entry.entryId)),
        ]),
      ),
    )
  }
  const allReviewsVisible = flightsWithReviews.every(
    ({ id, expanded, availableReviews }) =>
      expanded && availableReviews.every(({ result: entry }) => expandedReviews[id]?.has(entry.entryId)),
  )
  const anyReviewsExpanded = flightsWithReviews.some(({ id, availableReviews }) =>
    availableReviews.some(({ result: entry }) => expandedReviews[id]?.has(entry.entryId)),
  )
  const ownEntries = new Set(ownEntryIds)
  for (const { result: entry } of result?.myResults ?? []) ownEntries.add(entry.entryId)
  for (const flight of flights) {
    for (const { result: entry } of flight.myResults) ownEntries.add(entry.entryId)
  }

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
      {flights.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={secondaryButton}
            disabled={flights.every(({ expanded }) => expanded)}
            onClick={() => setAllFlightsExpanded(true)}
          >
            {t("showAllFlights")}
          </button>
          <button
            type="button"
            className={secondaryButton}
            disabled={flights.every(({ expanded }) => !expanded)}
            onClick={() => setAllFlightsExpanded(false)}
          >
            {t("hideAllFlights")}
          </button>
        </div>
      )}
      {flightsWithReviews.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondaryButton} disabled={allReviewsVisible} onClick={showAllReviews}>
            {t("showAllReviews")}
          </button>
          <button
            type="button"
            className={secondaryButton}
            disabled={!anyReviewsExpanded}
            onClick={() => setExpandedReviews({})}
          >
            {t("hideAllReviews")}
          </button>
        </div>
      )}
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
            {!draft && flights.length === 0 && result.results.length > 0 && (
              <details className="rounded-xl border border-harbor-200 bg-white p-3">
                <summary className="cursor-pointer font-semibold">{t("publishedResults")}</summary>
                <div className="mt-3">
                  <ResultTable
                    results={result.results}
                    caption={t("publishedResults")}
                    ownEntries={ownEntries}
                    showStage
                  />
                </div>
              </details>
            )}
            {!draft && <Unscored count={result.unscoredEntries} />}
          </>
        ) : (
          !canPublish && !result.closedRounds?.length && <p>{t("resultsHaveNotBeenPublishedYet")}</p>
        ))}
      {flights.map((flight) => {
        const caption =
          flight.stage && flight.stage !== "OVERALL_FINAL"
            ? [flight.name, stageLabels[flight.stage], flight.open !== undefined && t(flight.open ? "open" : "closed")]
                .filter(Boolean)
                .join(" · ")
            : flight.name
        const reviewsByEntry = new Map(
          flight.availableReviews.map(({ result: entry, reviews }) => [
            entry.entryId,
            <EntryReviews
              key={entry.entryId}
              entryId={entry.entryId}
              reviews={reviews}
              competitionId={competitionId}
              roundId={flight.id}
              publishedReviewRoundId={flight.publishedReviewRoundId}
            />,
          ]),
        )
        return (
          <details key={flight.id} className="rounded-xl border border-harbor-200 bg-white p-3" open={flight.expanded}>
            <summary
              className="cursor-pointer font-semibold"
              onClick={(event) => {
                event.preventDefault()
                setFlightOpenOverrides((overrides) => ({ ...overrides, [flight.id]: !flight.expanded }))
              }}
            >
              {caption}
            </summary>
            <div className="mt-3 grid gap-3">
              {flight.results.length > 0 ? (
                <ResultTable
                  results={flight.results}
                  caption={caption}
                  ownEntries={ownEntries}
                  reviewsByEntry={reviewsByEntry}
                  expandedEntries={expandedReviews[flight.id]}
                  onExpandedEntriesChange={(entries) =>
                    setExpandedReviews((current) => ({ ...current, [flight.id]: entries }))
                  }
                />
              ) : (
                <p>{t("noResultsAreReadyToBeRankedYet")}</p>
              )}
            </div>
          </details>
        )
      })}
      {canPublish && (
        <div className="grid gap-3">
          {draft && (
            <button
              className={clsx(secondaryButton, "justify-self-start")}
              type="button"
              onClick={preview.refetch}
              aria-busy={preview.isFetching}
              disabled={preview.isFetching}
            >
              {t("refreshResults")}
            </button>
          )}
          {preview.isLoading && !published.isLoading && <output>{t("loadingResults")}</output>}
          {preview.isError && <LoadError retry={preview.refetch}>{t("couldNotLoadResults")}</LoadError>}
          {draft && (
            <>
              {flights.length === 0 && <p>{t("noRoundsHaveBeenCreatedYet")}</p>}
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
                  aria-busy={preview.isFetching}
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
