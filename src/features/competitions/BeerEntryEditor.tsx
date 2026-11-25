import { skipToken } from "@reduxjs/toolkit/query"
import { useState } from "react"

import type {
  BeerEntryDetails,
  BeerEntryStyle,
  BeerEntryWrite,
  Carbonation,
  EntryFieldOptions,
  EntryFieldValue,
  Sweetness,
} from "@/api/generated"
import { formatRange } from "@/features/style-guidelines/styleFields"
import { getLocale } from "@/i18n/language"
import { t } from "@/i18n/messages"
import { formatStyleCode } from "@/shared/formatStyleCode"
import { DateInput } from "@/shared/forms/DateInput"
import { EditDialog, inputBox, InputError, nameValue, secondaryButton, textValue } from "@/shared/forms/EditDialog"
import { FieldLabel } from "@/shared/forms/FieldLabel"

import { useEntryStyleFieldsQuery, useEntryStylesQuery } from "./beerEntriesApi"
import { displayFieldValue, isBasicStyleField } from "./entryFieldLabels"
import { carbonationLabels, sweetnessLabels } from "./fermentationProfile"

const styleName = (style: BeerEntryStyle) => `${formatStyleCode(style.categoryNumber, style.code)} · ${style.name}`

const measurements = (form: FormData, isBeer: boolean, required: boolean) => {
  const abv = textValue(form, "abv")
  if (isBeer) {
    const ibu = textValue(form, "ibu")
    const ebc = textValue(form, "ebc")
    const brewDate = textValue(form, "brewDate")
    if (!required && !abv && !ibu && !ebc && !brewDate) return {}
    if (!abv || !ibu || !ebc || !brewDate) {
      throw new InputError(t("completeAbvIbuEbcAndBrewDate"))
    }
    return { abv: Number(abv), ibu: Number(ibu), ebc: Number(ebc), brewDate }
  }

  const productionDate = textValue(form, "productionDate")
  const sweetness = textValue(form, "sweetness") as Sweetness
  const carbonation = textValue(form, "carbonation") as Carbonation
  if (!required && !abv && !productionDate && !sweetness && !carbonation) return {}
  if (!abv || !productionDate || !sweetness || !carbonation) {
    throw new InputError(t("completeAbvProductionDateSweetnessAndCarbonation"))
  }
  return { abv: Number(abv), productionDate, sweetness, carbonation }
}

const StyleEntryFields = ({ options, saved }: { options: EntryFieldOptions; saved?: EntryFieldValue[] }) => (
  <fieldset className="grid gap-3 rounded-xl border border-harbor-200 p-3">
    <legend className="px-1 font-semibold">{t("styleSpecificFields")}</legend>
    {options.fields.map((field) => {
      const previous = saved?.find(({ field: recorded }) => recorded.id === field.id)
      return (
        <label key={field.id}>
          <FieldLabel required={field.required}>{field.label}</FieldLabel>
          {field.type === "BASE_STYLE" ? (
            <select className={inputBox} name={field.id} required={field.required} defaultValue={previous?.value ?? ""}>
              <option value="">{t("selectAStyle")}</option>
              {previous?.value && !options.baseStyles.some(({ id }) => id === previous.value) && (
                <option value={previous.value}>{displayFieldValue(previous)}</option>
              )}
              {options.baseStyles.map((choice) => (
                <option key={choice.id} value={choice.id}>
                  {formatStyleCode(choice.categoryNumber, choice.code)} · {choice.name}
                  {!isBasicStyleField(field) && ` (${choice.versionLabel})`}
                </option>
              ))}
            </select>
          ) : (
            <textarea
              className={inputBox}
              name={field.id}
              rows={3}
              maxLength={4000}
              required={field.required}
              defaultValue={previous?.value ?? ""}
            />
          )}
        </label>
      )
    })}
  </fieldset>
)

type BeerEntryEditorProps = {
  competitionId: string
  entry?: BeerEntryDetails
  conflictMessage?: string
  onSave: (body: BeerEntryWrite) => Promise<void>
  onClose: () => void
}

export const BeerEntryEditor = ({ competitionId, entry, conflictMessage, onSave, onClose }: BeerEntryEditorProps) => {
  const options = useEntryStylesQuery(competitionId)
  const [styleId, setStyleId] = useState(entry?.style.styleId ?? "")
  const customFields = useEntryStyleFieldsQuery(styleId ? { competitionId, styleId, entryId: entry?.id } : skipToken)
  const fieldOptions = customFields.currentData
  const [search, setSearch] = useState("")
  const term = search.trim().toLocaleLowerCase(getLocale())
  const groups = new Map<string, BeerEntryStyle[]>()
  for (const style of options.data ?? []) {
    const group = `${style.guidelineName} · ${style.versionLabel} · ${style.categoryNumber}. ${style.categoryName}`
    if (style.styleId === styleId || `${styleName(style)} ${group}`.toLocaleLowerCase(getLocale()).includes(term)) {
      const choices = groups.get(group) ?? []
      choices.push(style)
      groups.set(group, choices)
    }
  }
  const original = entry?.style
  const originalMissing = original && options.data && !options.data.some((style) => style.styleId === original.styleId)
  const sameStyle = original?.styleId === styleId
  const beverageType = sameStyle
    ? entry?.beverageType
    : options.data?.find((style) => style.styleId === styleId)?.beverageType
  const selectedStyle = options.data?.find((style) => style.styleId === styleId)
  const isBeer = beverageType === "BEER"
  const requireMeasurements = !!beverageType && (!sameStyle || entry?.abv != null)
  const ready = options.data && options.data.length > 0 && !options.isError

  return (
    <EditDialog
      title={entry ? t("editEntry") : t("enterAnItem")}
      submitLabel={entry ? t("save") : t("enterAnItem")}
      conflictMessage={conflictMessage}
      wide
      ready={(!!ready || !!entry) && !!fieldOptions && !customFields.isError}
      onClose={onClose}
      onSubmit={(form) =>
        onSave({
          name: nameValue(form, "name"),
          description: textValue(form, "description") || null,
          styleId,
          fieldValues: Object.fromEntries((fieldOptions?.fields ?? []).map(({ id }) => [id, textValue(form, id)])),
          ...(beverageType && measurements(form, isBeer, requireMeasurements)),
        })
      }
    >
      <label>
        <FieldLabel required>{t("entryName")}</FieldLabel>{" "}
        <input name="name" maxLength={160} required defaultValue={entry?.name} />
      </label>
      <label>
        {t("description")}{" "}
        <textarea
          className={inputBox}
          name="description"
          maxLength={8000}
          rows={3}
          defaultValue={entry?.description ?? ""}
        />
      </label>
      <fieldset className="grid gap-3 rounded-xl border border-harbor-200 p-3">
        <legend className="px-1 font-semibold">{t("styleLabel")}</legend>
        {options.isFetching && <output>{t("loadingStyles")}</output>}
        {options.isError && (
          <div className="flex flex-wrap items-center gap-3">
            <p className="error" role="alert">
              {t("couldNotLoadTheStyles")}
            </p>
            <button className={secondaryButton} type="button" onClick={options.refetch}>
              {t("tryAgain")}
            </button>
          </div>
        )}
        {options.data?.length === 0 && <p>{t("noStylesAreAvailableForEntryInThisCompetition")}</p>}
        {!!options.data?.length && (
          <label>
            {t("searchStyles")}{" "}
            <input
              type="search"
              placeholder={t("searchByNameCodeOrCollection")}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        )}
        {(entry || !!options.data?.length) && (
          <label>
            <FieldLabel required>{t("selectAStyle")}</FieldLabel>{" "}
            <select
              name="styleId"
              className={inputBox}
              required
              value={styleId}
              onChange={(event) => setStyleId(event.target.value)}
            >
              <option value="" disabled>
                {t("selectAStyle")}
              </option>
              {original && (originalMissing || !options.data) && (
                <option value={original.styleId}>{t("alreadyEnteredStyle", { style: styleName(original) })}</option>
              )}
              {[...groups].map(([group, choices]) => (
                <optgroup key={group} label={group}>
                  {choices.map((style) => (
                    <option key={style.styleId} value={style.styleId}>
                      {styleName(style)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        )}
        {term && groups.size === 0 && <p>{t("noStylesMatchYourSearch")}</p>}
      </fieldset>
      {customFields.isFetching && !fieldOptions && <output>{t("loadingStyleSpecificFields")}</output>}
      {customFields.isError && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="error" role="alert">
            {t("couldNotLoadTheStyleSpecificFields")}
          </p>
          <button className={secondaryButton} type="button" onClick={customFields.refetch}>
            {t("tryAgain")}
          </button>
        </div>
      )}
      {!!fieldOptions?.fields.length && (
        <StyleEntryFields key={styleId} options={fieldOptions} saved={sameStyle ? entry?.customFields : undefined} />
      )}
      <fieldset
        disabled={!beverageType}
        className={
          beverageType
            ? "grid items-start gap-3 rounded-xl border border-harbor-200 p-3 sm:grid-cols-2 lg:grid-cols-3"
            : "hidden"
        }
      >
        <legend className="px-1 font-semibold">{isBeer ? t("brewingDetails") : t("productionDetails")}</legend>
        {!requireMeasurements && (
          <p className="hint mb-2 sm:col-span-2 lg:col-span-3">
            {t("completeAllFourFieldsIfAddingProductionDetailsTo")}
          </p>
        )}
        <label>
          <FieldLabel required={requireMeasurements}>{t("abvVol")}</FieldLabel>{" "}
          <input
            name="abv"
            type="number"
            min="0"
            max="100"
            step="0.001"
            required={requireMeasurements}
            defaultValue={entry?.abv ?? ""}
            aria-describedby={
              selectedStyle?.abvMin != null || selectedStyle?.abvMax != null ? "abv-style-range" : undefined
            }
          />
          {(selectedStyle?.abvMin != null || selectedStyle?.abvMax != null) && (
            <span className="hint" id="abv-style-range">
              {t("styleSuggestedRange", { range: formatRange(selectedStyle.abvMin, selectedStyle.abvMax, "%") })}
            </span>
          )}
        </label>
        {isBeer ? (
          <>
            <label>
              <FieldLabel required={requireMeasurements}>{t("ibu")}</FieldLabel>{" "}
              <input
                name="ibu"
                type="number"
                min="0"
                max="99999.999"
                step="0.001"
                required={requireMeasurements}
                defaultValue={entry?.ibu ?? ""}
                aria-describedby={
                  selectedStyle?.ibuMin != null || selectedStyle?.ibuMax != null ? "ibu-style-range" : undefined
                }
              />
              {(selectedStyle?.ibuMin != null || selectedStyle?.ibuMax != null) && (
                <span className="hint" id="ibu-style-range">
                  {t("styleSuggestedRange", { range: formatRange(selectedStyle.ibuMin, selectedStyle.ibuMax) })}
                </span>
              )}
            </label>
            <label>
              <FieldLabel required={requireMeasurements}>{t("ebc")}</FieldLabel>{" "}
              <input
                name="ebc"
                type="number"
                min="0"
                max="99999.999"
                step="0.001"
                required={requireMeasurements}
                defaultValue={entry?.ebc ?? ""}
                aria-describedby={
                  selectedStyle?.ebcMin != null || selectedStyle?.ebcMax != null ? "ebc-style-range" : undefined
                }
              />
              {(selectedStyle?.ebcMin != null || selectedStyle?.ebcMax != null) && (
                <span className="hint" id="ebc-style-range">
                  {t("styleSuggestedRange", { range: formatRange(selectedStyle.ebcMin, selectedStyle.ebcMax) })}
                </span>
              )}
            </label>
            <DateInput
              label={t("brewDate")}
              name="brewDate"
              required={requireMeasurements}
              defaultValue={entry?.brewDate ?? ""}
            />
          </>
        ) : (
          <>
            <DateInput
              label={t("productionDate")}
              name="productionDate"
              required={requireMeasurements}
              defaultValue={entry?.productionDate ?? ""}
            />
            <label>
              <FieldLabel required={requireMeasurements}>{t("sweetness")}</FieldLabel>{" "}
              <select
                name="sweetness"
                className={inputBox}
                required={requireMeasurements}
                defaultValue={entry?.sweetness ?? ""}
              >
                <option value="">{t("selectSweetness")}</option>
                {Object.entries(sweetnessLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <FieldLabel required={requireMeasurements}>{t("carbonation")}</FieldLabel>{" "}
              <select
                name="carbonation"
                className={inputBox}
                required={requireMeasurements}
                defaultValue={entry?.carbonation ?? ""}
              >
                <option value="">{t("selectCarbonation")}</option>
                {Object.entries(carbonationLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
      </fieldset>
    </EditDialog>
  )
}
