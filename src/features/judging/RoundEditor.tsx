import { useState } from "react"

import { getLocale } from "@/i18n/language"
import { t } from "@/i18n/messages"
import { EditDialog, inputBox, InputError, nameValue } from "@/shared/forms/EditDialog"
import { FieldLabel } from "@/shared/forms/FieldLabel"
import { CheckboxSelectionButtons } from "@/shared/forms/SelectionButtons"
import { stageLabels } from "@/shared/judgingStage"
import type {
  CompetitionDetails,
  CompetitionStyleVersion,
  JudgingEntry,
  JudgingRoundWrite,
  JudgingStage,
  JudgingWorkspace,
} from "@/types"

import { sampleCode, siteLabel } from "./JudgingDetails"

type Props = {
  workspace: JudgingWorkspace
  competition: CompetitionDetails
  versions: CompetitionStyleVersion[]
  onSave: (round: JudgingRoundWrite) => Promise<void>
  onClose: () => void
}

export const RoundEditor = ({ workspace, competition, versions, onSave, onClose }: Props) => {
  const activeEntries = workspace.entries.filter((entry) => !entry.disqualificationComment)
  const [stage, setStage] = useState<JudgingStage>(competition.judgingStages[0])
  const [siteId, setSiteId] = useState("")
  const stages = competition.judgingStages
  const firstRounds = workspace.rounds.filter((round) => round.stage === stages[0])
  const firstEntries = new Set(firstRounds.flatMap((round) => round.entryIds))
  const categorySite = (entry: JudgingEntry) =>
    workspace.sites.find(
      (site) => site.versionId === entry.style.versionId && site.categoryNumber === entry.style.categoryNumber,
    )
  const availableStages = stages.filter((candidate, index) => {
    const current = workspace.rounds.filter((round) => round.stage === candidate)
    if (workspace.rounds.some((round) => stages.indexOf(round.stage) > index)) return false
    if (candidate === "OVERALL_FINAL" && current.length) return false
    if (index > 0) {
      const previous = workspace.rounds.filter((round) => round.stage === stages[index - 1])
      if (!previous.length || workspace.rounds.some((round) => stages.indexOf(round.stage) < index && !round.closed))
        return false
      if (activeEntries.some((entry) => !firstEntries.has(entry.id))) return false
      if (index > 1) {
        const earlierSites = new Set(
          workspace.rounds.filter((round) => round.stage === stages[index - 2]).map((round) => round.siteId),
        )
        if ([...earlierSites].some((id) => !previous.some((round) => round.siteId === id))) return false
      }
    }
    const scheduled = new Set(current.flatMap((round) => round.entryIds))
    const source =
      index === 0
        ? activeEntries
        : activeEntries.filter((entry) =>
            workspace.rounds.some((round) => round.stage === stages[index - 1] && round.entryIds.includes(entry.id)),
          )
    return source.some(
      (entry) =>
        !scheduled.has(entry.id) &&
        (candidate !== "CATEGORY_FINAL" || !current.some((round) => round.siteId === categorySite(entry)?.id)),
    )
  })
  const chosenStage = availableStages.includes(stage) ? stage : availableStages[0]
  const index = stages.indexOf(chosenStage)
  const current = workspace.rounds.filter((round) => round.stage === chosenStage)
  const scheduled = new Set(current.flatMap((round) => round.entryIds))
  const previous = index > 0 ? workspace.rounds.filter((round) => round.stage === stages[index - 1]) : []
  const previousIds = new Set(previous.map((round) => round.id))
  const sourceIds = new Set(previous.flatMap((round) => round.entryIds))
  const source = activeEntries.filter((entry) => index === 0 || sourceIds.has(entry.id))
  const sites = workspace.sites.filter(
    (site) =>
      chosenStage === "OVERALL_FINAL" ||
      ((chosenStage !== "CATEGORY_FINAL" || !current.some((round) => round.siteId === site.id)) &&
        source.some((entry) => categorySite(entry)?.id === site.id && !scheduled.has(entry.id))),
  )
  const selectedSite = sites.find((site) => site.id === siteId) ?? sites[0]
  const eligible = source.filter(
    (entry) =>
      selectedSite &&
      !scheduled.has(entry.id) &&
      (chosenStage === "OVERALL_FINAL" || categorySite(entry)?.id === selectedSite.id),
  )
  const scores = new Map(
    source.map((entry) => [
      entry.id,
      entry.assignments.flatMap((assignment) =>
        assignment.round && previousIds.has(assignment.round.id) && !assignment.ineligible && assignment.review
          ? [assignment.review.score]
          : [],
      ),
    ]),
  )
  const missingScores = index > 0 && source.some((entry) => !scores.get(entry.id)?.length)

  const suggested = new Set<string>()
  let tie = false
  if (index > 0) {
    const limit =
      stages[index - 1] === "PRELIMINARY" ? competition.preliminaryAdvances : competition.categoryFinalAdvances
    const byCategory = new Map<string, { id: string; total: number; count: number }[]>()
    for (const entry of eligible) {
      const entryScores = scores.get(entry.id) ?? []
      const category = categorySite(entry)?.id
      if (!category || !entryScores.length) continue
      const group = byCategory.get(category) ?? []
      group.push({ id: entry.id, total: entryScores.reduce((a, b) => a + b, 0), count: entryScores.length })
      byCategory.set(category, group)
    }
    for (const group of byCategory.values()) {
      group.sort((a, b) => b.total * a.count - a.total * b.count)
      const cutoff = group[limit - 1]
      const next = group[limit]
      const tied = cutoff && next && cutoff.total * next.count === next.total * cutoff.count
      if (tied) tie = true
      group.slice(0, limit).forEach((item) => {
        if (!tied || item.total * cutoff.count !== cutoff.total * item.count) suggested.add(item.id)
      })
    }
  } else if (chosenStage !== "PRELIMINARY") {
    eligible.forEach((entry) => suggested.add(entry.id))
  }

  return (
    <EditDialog
      title={t("createRound")}
      ready={!!chosenStage && !!eligible.length && !missingScores}
      conflictMessage={t("aRoundCannotBeCreatedAtThisStageRefresh")}
      onClose={onClose}
      onSubmit={(form) => {
        const entryIds = form.getAll("entryId").map(String)
        if (!chosenStage || !selectedSite || !entryIds.length) throw new InputError(t("selectAtLeastOneEntry"))
        return onSave({ stage: chosenStage, siteId: selectedSite.id, name: nameValue(form, "name"), entryIds })
      }}
    >
      {availableStages.length ? (
        <>
          <label>
            {t("stage")}{" "}
            <select
              className={inputBox}
              value={chosenStage}
              onChange={(event) => {
                setStage(event.target.value as JudgingStage)
                setSiteId("")
              }}
            >
              {availableStages.map((item) => (
                <option key={item} value={item}>
                  {stageLabels[item]}
                </option>
              ))}
            </select>
          </label>
          <label>
            <FieldLabel required>{t("judgingSite")}</FieldLabel>{" "}
            <select
              className={inputBox}
              value={selectedSite?.id ?? ""}
              onChange={(event) => setSiteId(event.target.value)}
              required
            >
              {sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {siteLabel(site, versions)}
                </option>
              ))}
            </select>
          </label>
          <label>
            <FieldLabel required>{t("roundName")}</FieldLabel>{" "}
            <input name="name" maxLength={160} required placeholder={stageLabels[chosenStage]} />
          </label>
          {index > 0 && <p>{t("automaticAdvancementCanBeOverridden")}</p>}
          {missingScores && (
            <p className="error" role="alert">
              {t("previousStageMissingScores")}
            </p>
          )}
          {tie && <p className="notice">{t("advancementTieNeedsDecision")}</p>}
          {index === 0 && chosenStage !== "PRELIMINARY" && <p>{t("firstFinalIncludesAllEntries")}</p>}
          <fieldset
            className="grid gap-2 rounded-lg border border-line-subtle p-3"
            key={`${chosenStage}-${selectedSite?.id}`}
          >
            <legend className="px-1 font-semibold">
              <FieldLabel required>{t("entriesInRound")}</FieldLabel>
            </legend>
            {!!eligible.length && <CheckboxSelectionButtons name="entryId" />}
            {eligible.map((entry) => {
              const entryScores = scores.get(entry.id) ?? []
              return (
                <label key={entry.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    name="entryId"
                    value={entry.id}
                    defaultChecked={suggested.has(entry.id)}
                    className="size-4! min-h-0! shrink-0 p-0!"
                  />
                  <span>
                    {entry.name} · {entry.style.categoryName} · {sampleCode(entry.id)}
                    {index > 0 &&
                      entryScores.length > 0 &&
                      ` · ${t("roundAverageValue", {
                        average: new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 4 }).format(
                          entryScores.reduce((a, b) => a + b, 0) / entryScores.length,
                        ),
                      })}`}
                  </span>
                </label>
              )
            })}
            {eligible.length === 0 && <p>{t("noEntriesAreAvailableForThisRound")}</p>}
          </fieldset>
        </>
      ) : (
        <p>{t("completeOpenRoundsBeforeCreatingTheNextFinal")}</p>
      )}
    </EditDialog>
  )
}
