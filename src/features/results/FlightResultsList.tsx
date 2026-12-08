import clsx from "clsx"
import { type ReactNode, useState } from "react"

import { JudgeSheetSummary } from "@/features/judging/JudgeSheetSummary"
import { getLanguage } from "@/i18n/language"
import { t } from "@/i18n/messages"
import { secondaryButton } from "@/shared/buttonStyles"
import { formatDate } from "@/shared/formatDate"
import { stageLabels } from "@/shared/judgingStage"
import type { OwnBeerResult } from "@/types"

import type { FlightResult } from "./flightResults"
import { ResultTable } from "./ResultTable"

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
  <div className="mt-3 grid grid-cols-1 gap-3">
    {reviews.some(({ sheet }) => sheet != null) && (
      <a
        className={clsx(secondaryButton, "justify-self-start")}
        href={`/api/v1/competitions/${competitionId}/results/${publishedReviewRoundId ? "" : `rounds/${roundId}/`}${entryId}/judge-sheets.pdf?${new URLSearchParams({ lang: getLanguage(), ...(publishedReviewRoundId && { roundId: publishedReviewRoundId }) })}`}
        download
      >
        {t("downloadJudgingSheetPdf")}
      </a>
    )}
    <ol className="grid gap-2 border-t border-surface-highlight pt-2">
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

type FlightResultsListProps = {
  competitionId: string
  results: FlightResult[]
  ownEntries: ReadonlySet<string>
  children?: ReactNode
}

export const FlightResultsList = ({ competitionId, results, ownEntries, children }: FlightResultsListProps) => {
  const [flightOpenOverrides, setFlightOpenOverrides] = useState<Record<string, boolean>>({})
  const [expandedReviews, setExpandedReviews] = useState<Record<string, ReadonlySet<string>>>({})
  const flights = results.map((flight) => {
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

  return (
    <>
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
      {children}
      {flights.map((flight) => {
        let openStatus: string | undefined
        if (flight.open !== undefined) openStatus = t(flight.open ? "open" : "closed")
        const caption =
          flight.stage && flight.stage !== "OVERALL_FINAL"
            ? [flight.name, stageLabels[flight.stage], openStatus].filter(Boolean).join(" · ")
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
          <details key={flight.id} className="rounded-lg border border-line-subtle bg-white p-3" open={flight.expanded}>
            <summary
              className="cursor-pointer font-semibold"
              onClick={(event) => {
                event.preventDefault()
                setFlightOpenOverrides((overrides) => ({ ...overrides, [flight.id]: !flight.expanded }))
              }}
            >
              {caption}
            </summary>
            <div className="mt-3 grid grid-cols-1 gap-3">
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
    </>
  )
}
