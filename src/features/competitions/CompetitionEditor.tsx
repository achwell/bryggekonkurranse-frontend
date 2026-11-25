import { useState } from "react"

import type { CompetitionDetails, CompetitionWrite, StyleGuidelineDetails } from "@/api/generated"
import { styleGuidelinesApi } from "@/features/style-guidelines/styleGuidelinesApi"
import { t } from "@/i18n/messages"
import { DateInput } from "@/shared/forms/DateInput"
import { EditDialog, inputBox, InputError, nameValue, secondaryButton, textValue } from "@/shared/forms/EditDialog"
import { FieldLabel } from "@/shared/forms/FieldLabel"
import { stageLabels, type JudgingStage } from "@/shared/judgingStage"

const stages: JudgingStage[] = ["PRELIMINARY", "CATEGORY_FINAL", "OVERALL_FINAL"]

const GuidelineField = ({
  guideline,
  competition,
}: {
  guideline: StyleGuidelineDetails
  competition?: CompetitionDetails
}) => {
  const preferredVersion = guideline.versions.find((version) => version.isDefault) ?? guideline.versions[0]
  const [versionId, setVersionId] = useState(() =>
    competition
      ? (competition.styleVersions.find((version) => version.guidelineId === guideline.id)?.versionId ?? "")
      : guideline.isDefault
        ? (preferredVersion?.id ?? "")
        : "",
  )

  return (
    <div className="grid gap-2">
      <label className="flex flex-wrap items-center gap-2">
        <input
          type="checkbox"
          className="size-4! min-h-0!"
          checked={versionId !== ""}
          disabled={!preferredVersion}
          onChange={(event) => setVersionId(event.target.checked ? (preferredVersion?.id ?? "") : "")}
        />
        {guideline.name}
        {guideline.isDefault ? t("defaultCollection") : ""}
      </label>
      {!preferredVersion && <p className="hint">{t("noVersionsAvailable")}</p>}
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
  const [selectedStages, setSelectedStages] = useState<JudgingStage[]>(competition?.judgingStages ?? stages)

  return (
    <EditDialog
      title={competition ? t("editCompetition") : t("createCompetition")}
      conflictMessage={t("competitionEditConflict")}
      ready={!!options.data && !options.isFetching && !options.isError}
      onClose={onClose}
      onSubmit={(form) => {
        const styleVersionIds = (options.data ?? []).map(({ id }) => textValue(form, id)).filter(Boolean)
        if (!selectedStages.length) throw new InputError(t("selectAtLeastOneStage"))
        return onSave({
          name: nameValue(form, "name"),
          eventDate: textValue(form, "eventDate") || null,
          description: textValue(form, "description") || null,
          styleVersionIds,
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
      <fieldset className="grid gap-3 rounded-xl border border-harbor-200 p-3">
        <legend className="px-1 font-semibold">{t("competitionStages")}</legend>
        <p className="hint">{t("stagesLockedAfterRoundCreated")}</p>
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
      <fieldset className="grid gap-3 rounded-xl border border-harbor-200 p-3">
        <legend className="px-1 font-semibold">{t("styleGuidelines")}</legend>
        {options.isFetching && <output>{t("loadingCollectionsAndVersions")}</output>}
        {options.isError && (
          <div className="flex flex-wrap items-center gap-3">
            <p className="error" role="alert">
              {t("couldNotLoadTheStyleGuidelines")}
            </p>
            <button className={secondaryButton} type="button" onClick={options.refetch}>
              {t("tryAgain")}
            </button>
          </div>
        )}
        {options.data?.length === 0 && <p>{t("thereAreNoCollectionsYet")}</p>}
        {options.data?.map((guideline) => (
          <GuidelineField key={guideline.id} guideline={guideline} competition={competition} />
        ))}
      </fieldset>
    </EditDialog>
  )
}
