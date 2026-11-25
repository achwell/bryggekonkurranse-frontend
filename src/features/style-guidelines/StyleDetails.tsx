import { useEffect, useRef } from "react"

import { t } from "@/i18n/messages"
import { formatDate } from "@/shared/formatDate"
import { formatStyleCode } from "@/shared/formatStyleCode"
import { secondaryButton } from "@/shared/forms/EditDialog"

import { formatRange, profileFields, vitalFields } from "./styleFields"
import type { StyleRow } from "./StyleTable"

export const StyleDetails = ({
  row,
  onClose,
  onEdit,
  onDelete,
}: {
  row: StyleRow
  onClose: () => void
  onEdit?: () => void
  onDelete?: () => void
}) => {
  const details = useRef<HTMLElement>(null)
  useEffect(() => details.current?.focus(), [])
  const { style, categoryName, categoryNumber } = row

  return (
    <section
      id="style-details"
      ref={details}
      tabIndex={-1}
      className="grid gap-5 rounded-2xl border border-harbor-200 bg-harbor-50 p-4 sm:p-6"
      aria-label={style.name}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-harbor-700">
            {formatStyleCode(categoryNumber, style.code)} · {categoryName}
          </p>
          <h3 className="mt-1 font-serif text-2xl">{style.name}</h3>
          {style.updated && (
            <p className="mt-1 text-sm">
              {t("lastUpdated")} <time dateTime={style.updated}>{formatDate(style.updated)}</time>
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {onEdit && (
            <button className={secondaryButton} type="button" onClick={onEdit}>
              {t("editStyle")}
            </button>
          )}
          {onDelete && (
            <button className="error px-2 underline" type="button" onClick={onDelete}>
              {t("deleteStyle")}
            </button>
          )}
          <button className={secondaryButton} type="button" onClick={onClose}>
            {t("closeDetails")}
          </button>
        </div>
      </div>
      {style.notes && <p className="whitespace-pre-line">{style.notes}</p>}
      {style.vitals && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl border border-harbor-200 bg-white p-3 text-sm sm:grid-cols-5">
          {vitalFields.map(({ lower, upper, label, unit }) => (
            <div key={lower}>
              <dt className="font-semibold">{label}</dt>
              <dd>{formatRange(style.vitals?.[lower], style.vitals?.[upper], unit)}</dd>
            </div>
          ))}
        </dl>
      )}
      <dl className="grid gap-3">
        {profileFields.map(({ key, label }) => {
          const value = style.profile?.[key]
          return (
            value && (
              <div key={key}>
                <dt className="font-semibold">{label}</dt>
                <dd className="whitespace-pre-line">{value}</dd>
              </div>
            )
          )
        })}
        {style.updatedNotes && (
          <div>
            <dt className="font-semibold">{t("changeNotes")}</dt>
            <dd className="whitespace-pre-line">{style.updatedNotes}</dd>
          </div>
        )}
      </dl>
    </section>
  )
}
