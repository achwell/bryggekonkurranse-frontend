import { useEffect, useRef, useState } from "react"
import { useDispatch } from "react-redux"
import { Link, useNavigate, useSearchParams } from "react-router"

import {
  AuthRequestError,
  createCompetition,
  deleteCompetition,
  updateCompetition,
  updateCompetitionOrganizers,
} from "@/api/client"
import { paths } from "@/app/paths"
import { refreshSessionOnError } from "@/features/auth/sessionErrors"
import { JudgeAssignments } from "@/features/judging/JudgeAssignments"
import { OrganizerJudging } from "@/features/judging/OrganizerJudging"
import { CompetitionResults } from "@/features/results/CompetitionResults"
import { invalidateRanking } from "@/features/results/resultsApi"
import { t } from "@/i18n/messages"
import { dangerButton, primaryButton, secondaryButton } from "@/shared/buttonStyles"
import { formatDate } from "@/shared/formatDate"
import { EditDialog } from "@/shared/forms/EditDialog"
import { LoadError } from "@/shared/LoadError"
import type { CompetitionDetails, Profile } from "@/types"

import { BeerEntries } from "./BeerEntries"
import { useBeerEntriesQuery } from "./beerEntriesApi"
import { CompetitionEditor } from "./CompetitionEditor"
import { CompetitionOrganizersEditor } from "./CompetitionOrganizersEditor"
import { useCompetitionsQuery } from "./competitionsApi"
import { competitionLink, CompetitionTable } from "./CompetitionTable"

type Editor = { kind: "create" } | { kind: "edit" | "delete" | "organizers"; competition: CompetitionDetails }

export const Competitions = ({
  profile,
  refreshSession,
}: {
  profile: Profile
  refreshSession: () => Promise<void>
}) => {
  const dispatch = useDispatch()
  const [editor, setEditor] = useState<Editor>()
  const [notice, setNotice] = useState("")
  const [search] = useSearchParams()
  const [tabSelection, setTabSelection] = useState<{ competitionId: string | null; tab: string }>({
    competitionId: null,
    tab: "results",
  })
  const tabRefs = useRef(new Map<string, HTMLButtonElement>())
  const navigate = useNavigate()
  const query = useCompetitionsQuery()
  const selectedId = search.get("konkurranse")
  const selected = query.data?.find((competition) => competition.id === selectedId)
  const activeTab = tabSelection.competitionId === selectedId ? tabSelection.tab : "results"
  const selectTab = (tab: string) => setTabSelection({ competitionId: selectedId, tab })
  const list = useRef<HTMLDivElement>(null)
  const returnFocus = useRef<string | null>(null)
  useEffect(() => {
    if (selectedId || !returnFocus.current) {
      return
    }
    const links = list.current?.querySelectorAll<HTMLAnchorElement>("a[data-competition-id]")
    const previous = Array.from(links ?? []).find((link) => link.dataset.competitionId === returnFocus.current)
    const target = previous ?? list.current?.querySelector<HTMLInputElement>('input[type="search"]')
    target?.focus()
    returnFocus.current = null
  }, [selectedId])
  const isBrewer = profile.roles.includes("BREWER")
  const ownEntries = useBeerEntriesQuery(selected?.id ?? "", { skip: !selected || !isBrewer })
  const isAdmin = profile.roles.includes("ADMIN")
  const isOrganizer = profile.roles.includes("ORGANIZER")
  const canCreate = isAdmin || isOrganizer
  const canManage = (competition: CompetitionDetails) =>
    isAdmin ||
    (isOrganizer && (competition.organizerId === profile.id || competition.coOrganizerIds.includes(profile.id)))
  const canManageOrganizers = (competition: CompetitionDetails) =>
    isAdmin || (isOrganizer && competition.organizerId === profile.id)
  const activeEditor =
    editor &&
    (editor.kind === "create"
      ? canCreate && !selectedId
      : editor.kind === "organizers"
        ? canManageOrganizers(editor.competition)
        : canManage(editor.competition))
      ? editor
      : undefined
  const closeEditor = () => setEditor(undefined)

  const save = async (action: () => Promise<void>) => {
    try {
      await action()
    } catch (failure) {
      await refreshSessionOnError(failure, refreshSession)
      if (failure instanceof AuthRequestError) {
        if (failure.status === 404) void query.refetch()
      }
      throw failure
    }
  }

  return (
    <>
      <h1>{t("competitions")}</h1>
      {canCreate && !selectedId && (
        <button type="button" className={`${primaryButton} mb-4 block`} onClick={() => setEditor({ kind: "create" })}>
          {t("createCompetition")}
        </button>
      )}
      {notice && <output className="notice mb-3 block">{notice}</output>}
      {query.isLoading && <output>{t("loadingCompetitions")}</output>}
      {query.isError && <LoadError retry={query.refetch}>{t("couldNotLoadCompetitions")}</LoadError>}
      {selected && (
        <section
          className="mb-6 grid grid-cols-1 gap-4 rounded-lg border border-line-subtle bg-surface-subtle p-4 sm:p-6"
          aria-label={selected.name}
        >
          <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:flex-wrap">
            <div>
              <h2 className="wrap-anywhere font-serif text-2xl">{selected.name}</h2>
              {selected.eventDate && (
                <time className="text-sm" dateTime={selected.eventDate}>
                  {formatDate(selected.eventDate)}
                </time>
              )}
            </div>
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              {canManage(selected) && (
                <>
                  <button
                    type="button"
                    className={secondaryButton}
                    onClick={() => setEditor({ kind: "edit", competition: selected })}
                  >
                    {t("editCompetition")}
                  </button>
                  <button
                    type="button"
                    className={dangerButton}
                    onClick={() => setEditor({ kind: "delete", competition: selected })}
                  >
                    {t("deleteCompetition")}
                  </button>
                </>
              )}
              {canManageOrganizers(selected) && (
                <button
                  type="button"
                  className={secondaryButton}
                  onClick={() => setEditor({ kind: "organizers", competition: selected })}
                >
                  {t("manageOrganizers")}
                </button>
              )}
              <Link
                className={secondaryButton}
                to={competitionLink(null, search)}
                preventScrollReset
                onClick={() => {
                  returnFocus.current = selected.id
                }}
              >
                {t("backToCompetitions")}
              </Link>
            </div>
          </div>
          {selected.registrationDeadline && (
            <p>
              {t("registrationDeadline")} ·{" "}
              <time dateTime={selected.registrationDeadline}>{formatDate(selected.registrationDeadline)}</time>
            </p>
          )}
          {selected.description && <p className="wrap-anywhere whitespace-pre-wrap">{selected.description}</p>}
          <div>
            <h3 className="font-semibold">{t("styleGuidelines")}</h3>
            {selected.styleVersions.length > 0 ? (
              <ul className="mt-2 flex flex-wrap gap-2">
                {selected.styleVersions.map((version) => (
                  <li key={version.versionId} className="max-w-full wrap-anywhere">
                    <Link
                      className={secondaryButton}
                      to={`${paths.styleGuidelines}?samling=${version.guidelineId}&versjon=${version.versionId}`}
                    >
                      {version.guidelineName} · {version.versionLabel}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p>{t("noVersionsSelected")}</p>
            )}
          </div>
          <div className="grid gap-4">
            <div
              role="tablist"
              aria-label={selected.name}
              className="flex gap-2 overflow-x-auto border-b border-line-subtle"
            >
              {[
                { id: "results", label: t("results") },
                ...(canManage(selected) ? [{ id: "organizing", label: t("judgingPlan") }] : []),
                ...(profile.roles.includes("JUDGE") ? [{ id: "judging", label: t("judge") }] : []),
                ...(isBrewer ? [{ id: "entries", label: t("myEntries") }] : []),
              ].map((tab, index, tabs) => (
                <button
                  key={tab.id}
                  ref={(node) => {
                    if (node) tabRefs.current.set(tab.id, node)
                    else tabRefs.current.delete(tab.id)
                  }}
                  id={`competition-tab-${tab.id}`}
                  role="tab"
                  aria-controls="competition-panel"
                  aria-selected={activeTab === tab.id}
                  tabIndex={activeTab === tab.id ? 0 : -1}
                  className="min-h-11 whitespace-nowrap px-3 font-semibold aria-selected:border-b-2 aria-selected:border-malt-400"
                  onClick={() => selectTab(tab.id)}
                  onKeyDown={(event) => {
                    const direction = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0
                    const targetIndex =
                      event.key === "Home"
                        ? 0
                        : event.key === "End"
                          ? tabs.length - 1
                          : (index + direction + tabs.length) % tabs.length
                    if (direction || event.key === "Home" || event.key === "End") {
                      event.preventDefault()
                      const target = tabs[targetIndex]
                      selectTab(target.id)
                      tabRefs.current.get(target.id)?.focus()
                    }
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div role="tabpanel" id="competition-panel" aria-labelledby={`competition-tab-${activeTab}`} tabIndex={0}>
              {activeTab === "results" && (
                <CompetitionResults
                  key={`results-${selected.id}`}
                  competitionId={selected.id}
                  canPublish={canManage(selected)}
                  ownEntryIds={ownEntries.currentData?.map(({ id }) => id)}
                  refreshSession={refreshSession}
                />
              )}
              {activeTab === "organizing" && canManage(selected) && (
                <OrganizerJudging
                  key={`organizer-${selected.id}`}
                  competitionId={selected.id}
                  versions={selected.styleVersions}
                  competition={selected}
                  refreshSession={refreshSession}
                />
              )}
              {activeTab === "judging" && profile.roles.includes("JUDGE") && (
                <JudgeAssignments
                  key={`judge-${selected.id}`}
                  competitionId={selected.id}
                  competitionName={selected.name}
                  refreshSession={refreshSession}
                />
              )}
              {activeTab === "entries" && isBrewer && (
                <BeerEntries key={selected.id} competition={selected} refreshSession={refreshSession} />
              )}
            </div>
          </div>
        </section>
      )}
      {selectedId && query.data && !selected && <p className="notice mb-3">{t("competitionNotFound")}</p>}
      {query.data && (
        <div ref={list} hidden={!!selected}>
          {query.data.length ? <CompetitionTable competitions={query.data} /> : <p>{t("thereAreNoCompetitionsYet")}</p>}
        </div>
      )}
      {activeEditor?.kind === "create" && (
        <CompetitionEditor
          onClose={closeEditor}
          onSave={(body) =>
            save(async () => {
              const { data } = await createCompetition({ body, throwOnError: true })
              await query.refetch()
              void navigate(competitionLink(data.id, search), { preventScrollReset: true })
              setNotice(t("competitionCreated"))
            })
          }
        />
      )}
      {activeEditor?.kind === "edit" && (
        <CompetitionEditor
          competition={activeEditor.competition}
          onClose={closeEditor}
          onSave={(body) =>
            save(async () => {
              await updateCompetition({ path: { id: activeEditor.competition.id }, body, throwOnError: true })
              dispatch(invalidateRanking(activeEditor.competition.id))
              await query.refetch()
              setNotice(t("competitionUpdated"))
            })
          }
        />
      )}
      {activeEditor?.kind === "organizers" && (
        <CompetitionOrganizersEditor
          competitionId={activeEditor.competition.id}
          onClose={closeEditor}
          onSave={(organizerIds) =>
            save(async () => {
              await updateCompetitionOrganizers({
                path: { id: activeEditor.competition.id },
                body: { organizerIds },
                throwOnError: true,
              })
              await query.refetch()
              setNotice(t("organizersUpdated"))
            })
          }
        />
      )}
      {activeEditor?.kind === "delete" && (
        <EditDialog
          title={t("deleteCompetition")}
          submitLabel={t("deleteCompetition")}
          conflictMessage={t("theCompetitionCannotBeDeletedBecauseItHasEntries")}
          destructive
          onClose={closeEditor}
          onSubmit={() =>
            save(async () => {
              await deleteCompetition({ path: { id: activeEditor.competition.id }, throwOnError: true })
              await query.refetch()
              void navigate(competitionLink(null, search), { preventScrollReset: true })
              setNotice(t("competitionDeleted"))
            })
          }
        >
          <p>
            {t("delete")} <strong>{activeEditor.competition.name}</strong>?
          </p>
        </EditDialog>
      )}
    </>
  )
}
