import { useEffect, useState } from "react"
import { useDispatch } from "react-redux"

import { AuthRequestError, createBeerEntry, deleteBeerEntry, updateBeerEntry } from "@/api/client"
import { refreshSessionOnError } from "@/features/auth/sessionErrors"
import { t } from "@/i18n/messages"
import { dangerButton, primaryButton, secondaryButton } from "@/shared/buttonStyles"
import { DisqualificationNotice } from "@/shared/DisqualificationNotice"
import { osloDateInputValue } from "@/shared/formatDate"
import { formatStyleCode } from "@/shared/formatStyleCode"
import { EditDialog, InputError } from "@/shared/forms/EditDialog"
import { LoadError } from "@/shared/LoadError"
import type { BeerEntryDetails, CompetitionDetails } from "@/types"

import { useBeerEntriesQuery } from "./beerEntriesApi"
import { BeerEntryEditor } from "./BeerEntryEditor"
import { invalidateEntryChange } from "./competitionChanges"
import { EntryMeasurementsDetails, EntryStyleFieldsDetails } from "./EntrySubmittedDetails"

type Editor = { kind: "create" } | { kind: "edit" | "delete"; entry: BeerEntryDetails }

export const BeerEntries = ({
  competition,
  refreshSession,
}: {
  competition: CompetitionDetails
  refreshSession: () => Promise<void>
}) => {
  const dispatch = useDispatch()
  const competitionId = competition.id
  const [today, setToday] = useState(() => osloDateInputValue(new Date()))
  useEffect(() => {
    const updateToday = () => setToday(osloDateInputValue(new Date()))
    const interval = window.setInterval(updateToday, 60_000)
    document.addEventListener("visibilitychange", updateToday)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener("visibilitychange", updateToday)
    }
  }, [])
  const registrationClosed = !!competition.registrationDeadline && competition.registrationDeadline < today
  const query = useBeerEntriesQuery(competitionId)
  const [editor, setEditor] = useState<Editor>()
  const [notice, setNotice] = useState("")
  const closeEditor = () => setEditor(undefined)

  const save = async (action: () => Promise<unknown>, message: string) => {
    try {
      await action()
    } catch (failure) {
      await refreshSessionOnError(failure, refreshSession)
      if (failure instanceof AuthRequestError) {
        if (failure.status === 404) void query.refetch()
        if (failure.status === 422) {
          throw new InputError(t("thisStyleIsNoLongerAvailableReopenTheForm"))
        }
      }
      throw failure
    }
    dispatch(invalidateEntryChange(competitionId))
    setNotice(message)
  }

  return (
    <section className="grid gap-3 border-t border-line-subtle pt-4" aria-label={t("myEntries")}>
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="font-serif text-xl">{t("myEntries")}</h3>
        {!registrationClosed && competition.styleVersions.length > 0 && (
          <button type="button" className={primaryButton} onClick={() => setEditor({ kind: "create" })}>
            {t("enterAnItem")}
          </button>
        )}
      </div>
      {registrationClosed && <p>{t("registrationDeadlinePassed")}</p>}
      {notice && <output className="notice">{notice}</output>}
      {query.isLoading && <output>{t("loadingEntries")}</output>}
      {query.isError && <LoadError retry={query.refetch}>{t("couldNotLoadTheEntries")}</LoadError>}
      {competition.styleVersions.length === 0 && <p>{t("noStyleGuidelinesHaveBeenSelectedForThisCompetition")}</p>}
      {query.data?.length === 0 && <p>{t("youHaveNoEntriesInThisCompetition")}</p>}
      {!!query.data?.length && (
        <ul className="divide-y divide-line-subtle rounded-xl border border-line-subtle bg-white">
          {query.data.map((entry) => (
            <li className="flex flex-wrap items-start justify-between gap-3 p-3" key={entry.id}>
              <div className="max-w-full break-words">
                <h4 className="font-semibold">{entry.name}</h4>
                <p className="text-sm text-accent-strong">
                  {formatStyleCode(entry.style.categoryNumber, entry.style.code)} · {entry.style.name} ·{" "}
                  {entry.style.guidelineName} {entry.style.versionLabel}
                </p>
                {entry.description && <p className="mt-1 whitespace-pre-wrap text-sm">{entry.description}</p>}
                {entry.disqualificationComment && <DisqualificationNotice comment={entry.disqualificationComment} />}
                <EntryStyleFieldsDetails fields={entry.customFields} />
                <EntryMeasurementsDetails measurements={entry} />
              </div>
              {!registrationClosed && (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={secondaryButton} onClick={() => setEditor({ kind: "edit", entry })}>
                    {t("editEntry")}
                  </button>
                  <button type="button" className={dangerButton} onClick={() => setEditor({ kind: "delete", entry })}>
                    {t("deleteEntry")}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {editor?.kind === "create" && (
        <BeerEntryEditor
          competitionId={competitionId}
          conflictMessage={t("entriesAreClosedBecauseTheFinalsHaveStartedOr")}
          onClose={closeEditor}
          onSave={(body) =>
            save(() => createBeerEntry({ path: { competitionId }, body, throwOnError: true }), t("entrySubmitted"))
          }
        />
      )}
      {editor?.kind === "edit" && (
        <BeerEntryEditor
          competitionId={competitionId}
          entry={editor.entry}
          conflictMessage={t("theStyleCannotBeChangedIfTheEntryIs")}
          onClose={closeEditor}
          onSave={(body) =>
            save(
              () =>
                updateBeerEntry({
                  path: { competitionId, entryId: editor.entry.id },
                  body,
                  throwOnError: true,
                }),
              t("entryUpdated"),
            )
          }
        />
      )}
      {!registrationClosed && editor?.kind === "delete" && (
        <EditDialog
          title={t("deleteEntry")}
          submitLabel={t("deleteEntry")}
          conflictMessage={t("registrationDeadlinePassed")}
          destructive
          onClose={closeEditor}
          onSubmit={() =>
            save(
              () => deleteBeerEntry({ path: { competitionId, entryId: editor.entry.id }, throwOnError: true }),
              t("entryDeleted"),
            )
          }
        >
          <p>
            {t("withdrawTheEntry")} <strong>{editor.entry.name}</strong>?
          </p>
        </EditDialog>
      )}
    </section>
  )
}
