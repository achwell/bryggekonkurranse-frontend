import type { RankedBeerResult } from "@/api/generated"
import { getLocale } from "@/i18n/language"
import { t } from "@/i18n/messages"
import { formatStyleCode } from "@/shared/formatStyleCode"
import { stageLabels } from "@/shared/judgingStage"

const scoreFormat = new Intl.NumberFormat(getLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const formatAverage = (score: number) => scoreFormat.format(score)

export const ResultTable = ({ results, caption }: { results: RankedBeerResult[]; caption: string }) => (
  <div className="overflow-x-auto rounded-xl border border-harbor-200 bg-white">
    <table className="w-full text-left text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead className="bg-harbor-50">
        <tr>
          <th scope="col" className="p-3 text-right">
            {t("place")}
          </th>
          <th scope="col" className="p-3">
            {t("entry")}
          </th>
          <th scope="col" className="p-3">
            {t("breweryName")}
          </th>
          <th scope="col" className="p-3">
            {t("styleLabel")}
          </th>
          <th scope="col" className="p-3 text-right">
            {t("averageScore")}
          </th>
          <th scope="col" className="p-3 text-right">
            {t("reviews")}
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-harbor-100">
        {results.map(({ entryId, rank, name, style, averageScore, reviewCount, judgingStage, breweryName }) => (
          <tr key={entryId}>
            <td className="p-3 text-right font-semibold tabular-nums">{rank}</td>
            <th scope="row" className="min-w-28 p-3 font-semibold">
              {name}
            </th>
            <td className="min-w-28 p-3">{breweryName ?? t("breweryUnavailable")}</td>
            <td className="min-w-28 p-3">
              {formatStyleCode(style.categoryNumber, style.code)} · {style.name}
              <span className="block text-harbor-700">
                {style.guidelineName} {style.versionLabel}
              </span>
            </td>
            <td className="p-3 text-right font-semibold tabular-nums">
              {formatAverage(averageScore)}
              {judgingStage && <span className="block text-xs font-normal">{stageLabels[judgingStage]}</span>}
            </td>
            <td className="p-3 text-right tabular-nums">{reviewCount}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
)
