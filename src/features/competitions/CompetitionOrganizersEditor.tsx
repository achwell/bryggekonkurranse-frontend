import { useState } from "react"

import { t } from "@/i18n/messages"
import { EditDialog } from "@/shared/forms/EditDialog"
import { LoadError } from "@/shared/LoadError"
import { CheckboxSelectionButtons } from "@/shared/forms/SelectionButtons"

import { useCompetitionOrganizersQuery } from "./competitionsApi"

export const CompetitionOrganizersEditor = ({
  competitionId,
  onClose,
  onSave,
}: {
  competitionId: string
  onClose: () => void
  onSave: (organizerIds: string[]) => Promise<void>
}) => {
  const query = useCompetitionOrganizersQuery(competitionId)
  const [retrying, setRetrying] = useState(false)
  const data = query.data
  const retry = async () => {
    setRetrying(true)
    try {
      await query.refetch()
    } finally {
      setRetrying(false)
    }
  }
  return (
    <EditDialog
      title={t("manageOrganizers")}
      ready={!!query.data && !query.isFetching && !query.isError}
      onClose={onClose}
      onSubmit={(form) => onSave(form.getAll("organizerId").map(String))}
    >
      <p>{t("organizerAccessExplanation")}</p>
      {query.isFetching && (
        <output role="status" aria-live="polite" className="mb-3 inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="size-4 animate-spin rounded-full border-2 border-line-control border-t-malt-400"
          />
          {t("loadingOrganizers")}
        </output>
      )}
      {(query.isError || retrying) && (
        <LoadError retry={() => void retry()} disabled={query.isFetching || retrying}>
          {t("couldNotLoadOrganizers")}
        </LoadError>
      )}
      {data?.candidates.length === 0 && <p>{t("noOrganizersAvailable")}</p>}
      {!!data?.candidates.length && <CheckboxSelectionButtons name="organizerId" />}
      {data?.candidates.map((candidate) => (
        <label key={candidate.id} className="flex items-center gap-2">
          <input
            type="checkbox"
            name="organizerId"
            value={candidate.id}
            defaultChecked={data.selectedIds.includes(candidate.id)}
            className="size-4! min-h-0! shrink-0 p-0!"
          />
          {candidate.name}
          {!candidate.active && ` (${t("organizerRoleMissing")})`}
        </label>
      ))}
    </EditDialog>
  )
}
