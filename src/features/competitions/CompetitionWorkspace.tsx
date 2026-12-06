import { useState } from "react"
import { useSearchParams } from "react-router"

import { t } from "@/i18n/messages"
import { EditDialog } from "@/shared/forms/EditDialog"
import { primaryButton } from "@/shared/buttonStyles"
import type { CompetitionDetails, Profile } from "@/types"

import { CompetitionEditor } from "./CompetitionEditor"
import { CompetitionOrganizersEditor } from "./CompetitionOrganizersEditor"
import { useCompetitionMutations } from "./useCompetitionMutations"
import { useCompetitionAccess } from "./useCompetitionAccess"
import { CompetitionDetailView } from "./CompetitionDetailView"
import type { CompetitionPageView } from "./useCompetitionPage"

export type CompetitionWorkspaceEditorSelection = { kind: "create" } | { kind: "edit" | "delete" | "organizers"; competition: CompetitionDetails }

export type CompetitionWorkspaceContext = {
  view: CompetitionPageView
  ownEntryIds?: string[]
  onBack: () => void
  profile: Profile
  refreshSession: () => Promise<void>
}

type Props = {
  context: CompetitionWorkspaceContext
  onNotice: (notice: string) => void
}

export const CompetitionWorkspace = ({ context, onNotice }: Props) => {
  const { view, ownEntryIds, onBack, profile, refreshSession } = context
  const selected = view.kind === "detail" ? view.competition : undefined
  const [search] = useSearchParams()
  const [editor, setEditor] = useState<CompetitionWorkspaceEditorSelection>()
  const { canCreate, canManage, canManageOrganizers } = useCompetitionAccess(profile)
  const mutations = useCompetitionMutations(refreshSession, onNotice)
  const close = () => setEditor(undefined)
  const active = editor && (editor.kind === "create" ? canCreate && view.kind === "list" : editor.kind === "organizers" ? canManageOrganizers(editor.competition) : canManage(editor.competition)) ? editor : undefined

  return <>
    {selected && <CompetitionDetailView key={selected.id} context={{ ...context, selected, onEdit: setEditor }} />}
    {canCreate && view.kind === "list" && <button type="button" className={`${primaryButton} mb-4 block`} onClick={() => setEditor({ kind: "create" })}>{t("createCompetition")}</button>}
    {active?.kind === "create" && <CompetitionEditor onClose={close} onSave={mutations.create} />}
    {active?.kind === "edit" && <CompetitionEditor competition={active.competition} onClose={close} onSave={(body) => mutations.update(active.competition, body)} />}
    {active?.kind === "organizers" && <CompetitionOrganizersEditor competitionId={active.competition.id} onClose={close} onSave={(organizerIds) => mutations.updateOrganizers(active.competition.id, organizerIds)} />}
    {active?.kind === "delete" && <EditDialog title={t("deleteCompetition")} submitLabel={t("deleteCompetition")} conflictMessage={t("theCompetitionCannotBeDeletedBecauseItHasEntries")} destructive onClose={close} onSubmit={() => mutations.remove(active.competition)}><p>{t("delete")} <strong>{active.competition.name}</strong>?</p></EditDialog>}
  </>
}
