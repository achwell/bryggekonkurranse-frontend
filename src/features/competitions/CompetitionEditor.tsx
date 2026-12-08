import { useState } from "react"

import { styleGuidelinesApi } from "@/features/style-guidelines/styleGuidelinesApi"
import { t } from "@/i18n/messages"
import { DateInput } from "@/shared/forms/DateInput"
import { EditDialog, inputBox, InputError, nameValue, textValue } from "@/shared/forms/EditDialog"
import { FieldLabel } from "@/shared/forms/FieldLabel"
import { CheckboxSelectionButtons, SelectionButtons } from "@/shared/forms/SelectionButtons"
import { stageLabels } from "@/shared/judgingStage"
import { LoadError } from "@/shared/LoadError"
import type { CompetitionDetails, CompetitionWrite, JudgingStage, StyleGuidelineDetails } from "@/types"

const stages: JudgingStage[] = ["PRELIMINARY", "CATEGORY_FINAL", "OVERALL_FINAL"]

const preferredVersionId = (guideline: StyleGuidelineDetails) =>
  (guideline.versions.find((version) => version.isDefault) ?? guideline.versions[0])?.id ?? ""

const CategoryFields = ({
  guidelineId,
  versionId,
  selectedCategories,
}: {
  guidelineId: string
  versionId: string
  selectedCategories?: number[] | null
}) => {
  const query = styleGuidelinesApi.useStyleVersionQuery({ guidelineId, versionId })
  const categories = query.currentData?.version.categories
  const name = `category-${versionId}`
  if (query.isError) return <LoadError retry={query.refetch}>{t("couldNotLoadCompetitionCategories")}</LoadError>
  if (!categories || query.isFetching) return <output>{t("loadingCompetitionCategories")}</output>

  return (
    <fieldset className="grid gap-2 rounded-lg border border-line-subtle p-3">
      <legend className="px-1 font-semibold">{t("competitionMainCategories")}</legend>
      <input type="hidden" name={`count-${name}`} value={categories.length} />
      {categories.length > 0 && <CheckboxSelectionButtons name={name} />}
      {categories.map((category) => (
        <label key={category.number} className="flex items-center gap-2">
          <input
            type="checkbox"
            name={name}
            value={category.number}
            defaultChecked={!selectedCategories?.length || selectedCategories.includes(category.number)}
            className="size-4! min-h-0! shrink-0 p-0!"
          />
          {category.number} · {category.name}
        </label>
      ))}
      {categories.length === 0 && <p>{t("noCompetitionCategories")}</p>}
    </fieldset>
  )
}

const GuidelineField = ({
  guideline,
  versionId,
  setVersionId,
  competition,
}: {
  guideline: StyleGuidelineDetails
  versionId: string
  setVersionId: (versionId: string) => void
  competition?: CompetitionDetails
}) => {
  const preferred = preferredVersionId(guideline)
  return (
    <div className="grid gap-2">
      <label className="flex flex-wrap items-center gap-2">
        <input
          type="checkbox"
          className="size-4! min-h-0!"
          checked={versionId !== ""}
          disabled={!preferred}
          onChange={(event) => setVersionId(event.target.checked ? preferred : "")}
        />
        <span>
          {guideline.name}
          {guideline.isDefault ? t("defaultCollection") : ""}
        </span>
      </label>
      {!preferred && <p className="hint">{t("noVersionsAvailable")}</p>}
      {versionId && (
        <label>
          {t("versionForCollection", { collection: guideline.name })}
          <select
            className={inputBox}
            name={guideline.id}
            value={versionId}
            onChange={(event) => setVersionId(event.target.value)}
          >
            {!guideline.versions.some((version) => version.id === versionId) && (
              <option value={versionId}>{t("thisVersionIsNoLongerAvailable")}</option>
            )}
            {guideline.versions.map((version) => (
              <option key={version.id} value={version.id}>
                {version.label}
                {version.isDefault ? t("default") : ""}
              </option>
            ))}
          </select>
        </label>
      )}
      {versionId && (
        <CategoryFields
          key={versionId}
          guidelineId={guideline.id}
          versionId={versionId}
          selectedCategories={
            competition?.styleVersions.find((version) => version.versionId === versionId)?.categoryNumbers
          }
        />
      )}
    </div>
  )
}

type CompetitionEditorProps = {
  competition?: CompetitionDetails
  onSave: (body: CompetitionWrite) => Promise<void>
  onClose: () => void
}

export const CompetitionEditor = ({ competition, onSave, onClose }: CompetitionEditorProps) => {
  const options = styleGuidelinesApi.useStyleGuidelineOptionsQuery()
  const [versionOverrides, setVersionOverrides] = useState<Record<string, string>>({})
  const selectedVersionId = (guideline: StyleGuidelineDetails) =>
    versionOverrides[guideline.id] ??
    (competition
      ? (competition.styleVersions.find((version) => version.guidelineId === guideline.id)?.versionId ?? "")
      : guideline.isDefault
        ? preferredVersionId(guideline)
        : "")

  const [selectedStages, setSelectedStages] = useState<JudgingStage[]>(competition?.judgingStages ?? stages)

  return (
    <EditDialog
      title={competition ? t("editCompetition") : t("createCompetition")}
      conflictMessage={t("competitionEditConflict")}
      ready={!!options.data && !options.isFetching && !options.isError}
      onClose={onClose}
      onSubmit={(form) => {
        const styleVersionIds = (options.data ?? []).map(({ id }) => textValue(form, id)).filter(Boolean)
        const styleCategorySelections = styleVersionIds.flatMap((versionId) => {
          const name = `category-${versionId}`
          const count = form.get(`count-${name}`)
          if (count == null) throw new InputError(t("waitForCompetitionCategories"))
          const categoryNumbers = form.getAll(name).map(Number)
          if (Number(count) > 0 && !categoryNumbers.length)
            throw new InputError(t("selectAtLeastOneCompetitionCategory"))
          return categoryNumbers.length < Number(count) ? [{ versionId, categoryNumbers }] : []
        })
        if (!selectedStages.length) throw new InputError(t("selectAtLeastOneStage"))
        return onSave({
          name: nameValue(form, "name"),
          eventDate: textValue(form, "eventDate") || null,
          registrationDeadline: textValue(form, "registrationDeadline") || null,
          shareCategoryReviews: form.has("shareCategoryReviews"),
          showJudgeNames: form.has("showJudgeNames"),
          description: textValue(form, "description") || null,
          styleVersionIds,
          styleCategorySelections,
          judgingStages: selectedStages,
          preliminaryAdvances: Number(textValue(form, "preliminaryAdvances") || competition?.preliminaryAdvances || 1),
          categoryFinalAdvances: Number(
            textValue(form, "categoryFinalAdvances") || competition?.categoryFinalAdvances || 1,
          ),
        })
      }}
    >
      <label>
        <FieldLabel required>{t("competitionName")}</FieldLabel>{" "}
        <input name="name" maxLength={160} required defaultValue={competition?.name} />
      </label>
      <fieldset className="grid gap-3 rounded-xl border border-line-subtle p-3">
        <legend className="px-1 font-semibold">{t("competitionStages")}</legend>
        <p className="hint">{t("stagesLockedAfterRoundCreated")}</p>
        <SelectionButtons selectAll={() => setSelectedStages(stages)} clearAll={() => setSelectedStages([])} />
        {stages.map((stage) => (
          <label key={stage} className="flex items-center gap-2">
            <input
              type="checkbox"
              className="size-4! min-h-0!"
              checked={selectedStages.includes(stage)}
              onChange={(event) => {
                const checked = event.target.checked
                setSelectedStages(stages.filter((item) => (item === stage ? checked : selectedStages.includes(item))))
              }}
            />
            {stageLabels[stage]}
          </label>
        ))}
        {selectedStages.slice(0, -1).map((stage) => (
          <label key={stage}>
            {t("advancesPerCategory", { stage: stageLabels[stage] })}
            <input
              type="number"
              name={stage === "PRELIMINARY" ? "preliminaryAdvances" : "categoryFinalAdvances"}
              min={1}
              max={2147483647}
              step={1}
              required
              defaultValue={
                stage === "PRELIMINARY"
                  ? (competition?.preliminaryAdvances ?? 1)
                  : (competition?.categoryFinalAdvances ?? 1)
              }
            />
          </label>
        ))}
      </fieldset>
      <DateInput label={t("date")} name="eventDate" defaultValue={competition?.eventDate ?? ""} />
      <DateInput
        label={t("registrationDeadline")}
        name="registrationDeadline"
        defaultValue={competition?.registrationDeadline ?? ""}
      />
      <label>
        <input type="checkbox" name="showJudgeNames" defaultChecked={competition?.showJudgeNames ?? false} />
        {t("showJudgeNamesOnSheets")}
      </label>
      <label className="items-start!">
        <input
          type="checkbox"
          name="shareCategoryReviews"
          className="size-4! min-h-0!"
          defaultChecked={competition?.shareCategoryReviews ?? false}
        />
        <span>
          {t("shareCategoryReviews")}
          <span className="hint block">{t("shareCategoryReviewsDescription")}</span>
        </span>
      </label>
      <label>
        {t("description")}{" "}
        <textarea
          className={inputBox}
          name="description"
          maxLength={8000}
          rows={3}
          defaultValue={competition?.description ?? ""}
        />
      </label>
      <fieldset className="grid gap-3 rounded-xl border border-line-subtle p-3">
        <legend className="px-1 font-semibold">{t("styleGuidelines")}</legend>
        {options.isFetching && <output>{t("loadingCollectionsAndVersions")}</output>}
        {options.isError && <LoadError retry={options.refetch}>{t("couldNotLoadTheStyleGuidelines")}</LoadError>}
        {options.data?.length === 0 && <p>{t("thereAreNoCollectionsYet")}</p>}
        {!!options.data?.length && (
          <SelectionButtons
            selectAll={() =>
              setVersionOverrides(
                Object.fromEntries(
                  (options.data ?? []).map((guideline) => [
                    guideline.id,
                    selectedVersionId(guideline) || preferredVersionId(guideline),
                  ]),
                ),
              )
            }
            clearAll={() => setVersionOverrides(Object.fromEntries((options.data ?? []).map(({ id }) => [id, ""])))}
          />
        )}
        {options.data?.map((guideline) => (
          <GuidelineField
            key={guideline.id}
            guideline={guideline}
            competition={competition}
            versionId={selectedVersionId(guideline)}
            setVersionId={(versionId) => setVersionOverrides((current) => ({ ...current, [guideline.id]: versionId }))}
          />
        ))}
      </fieldset>
    </EditDialog>
  )
}
