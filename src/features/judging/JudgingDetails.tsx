import type { BeerEntryStyle, CompetitionStyleVersion, JudgeReview, JudgingSite } from "@/api/generated"
import { t } from "@/i18n/messages"
import { formatDate } from "@/shared/formatDate"
import { formatStyleCode } from "@/shared/formatStyleCode"
import { secondaryButton } from "@/shared/forms/EditDialog"

import { JudgeSheetSummary } from "./JudgeSheet"

export const sampleCode = (entryId: string) => entryId.replaceAll("-", "").slice(0, 12).toUpperCase()

export const JudgingStyle = ({ style }: { style: BeerEntryStyle }) => (
  <p className="text-sm text-harbor-800">
    {formatStyleCode(style.categoryNumber, style.code)} · {style.name} · {style.guidelineName} {style.versionLabel}
  </p>
)

export const ReviewSummary = ({ review }: { review?: JudgeReview | null }) =>
  review ? (
    <>
      <p className="text-sm font-semibold">{t("scoreOutOfMaximum", { score: review.score, maximum: 50 })}</p>
      {review.sheet && <JudgeSheetSummary sheet={review.sheet} />}
      {!review.sheet && review.date && (
        <p className="text-sm">
          <time dateTime={review.date}>{formatDate(review.date)}</time>
        </p>
      )}
      {review.feedback && <p className="break-words whitespace-pre-wrap text-sm">{review.feedback}</p>}
    </>
  ) : (
    <p className="text-sm text-harbor-800">{t("awaitingReview")}</p>
  )

export const JudgingLoadError = ({ message, retry }: { message: string; retry: () => void }) => (
  <div className="flex flex-wrap items-center gap-3">
    <p className="error" role="alert">
      {message}
    </p>
    <button className={secondaryButton} type="button" onClick={retry}>
      {t("tryAgain")}
    </button>
  </div>
)

export const siteLabel = (site: JudgingSite, versions: CompetitionStyleVersion[]) => {
  const version = versions.find((item) => item.versionId === site.versionId)
  return [
    site.name,
    version && `${version.guidelineName} ${version.versionLabel}`,
    t("judgingCategory", { number: site.categoryNumber }),
  ]
    .filter(Boolean)
    .join(" · ")
}
