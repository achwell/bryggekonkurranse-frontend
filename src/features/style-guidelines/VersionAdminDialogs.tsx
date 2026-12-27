import {
  ApiRequestError,
  createStyleGuidelineVersion,
  deleteStyleGuidelineVersion,
  setDefaultStyleVersion,
  uploadStyleGuidelineVersionSource,
} from "@/api/client"
import { apiErrorMessage } from "@/api/errorMessages"
import { t } from "@/i18n/messages"
import { EditDialog, InputError, nameValue, textValue } from "@/shared/forms/EditDialog"
import { FieldLabel } from "@/shared/forms/FieldLabel"

import type { StyleGuidelineAdminAction } from "./StyleGuidelineAdminDialog"
import { StyleImportDialog } from "./StyleImportDialog"
import { needsVersionRefresh, saveVersion } from "./versionChanges"

type Action = Extract<
  StyleGuidelineAdminAction,
  { kind: "setDefaultVersion" | "createVersion" | "importVersion" | "uploadSource" | "editVersion" | "deleteVersion" }
>

type Props = {
  editor: Action
  close: () => void
  select: (guidelineId: string, versionId?: string) => void
  setNotice: (message: string) => void
  refreshLists: () => Promise<void> | void
  refreshSession: () => Promise<void>
  run: (action: () => Promise<void>) => Promise<void>
  invalidateVersion: (versionId: string) => void
}

export const VersionAdminDialogs = ({
  editor,
  close,
  select,
  setNotice,
  refreshLists,
  refreshSession,
  run,
  invalidateVersion,
}: Props) => {
  switch (editor.kind) {
    case "createVersion":
      return (
        <EditDialog
          title={t("createVersion")}
          onClose={close}
          onSubmit={(form) =>
            run(async () => {
              const id = editor.guideline.id
              const { data } = await createStyleGuidelineVersion({
                path: { guidelineId: id },
                body: {
                  label: nameValue(form, "label"),
                  categories: form.has("copy") ? (editor.source?.version.categories ?? []) : [],
                },
                throwOnError: true,
              })
              await refreshLists()
              select(id, data.id)
              setNotice(t("versionCreated"))
            })
          }
        >
          <label>
            <FieldLabel required>{t("versionName")}</FieldLabel> <input name="label" maxLength={80} required />
          </label>
          {editor.source && (
            <label className="flex items-center gap-2">
              <input className="size-4! min-h-0! shrink-0 p-0!" type="checkbox" name="copy" />
              {t("copyCategoriesAndStylesFromVersion", { version: editor.source.version.label })}
            </label>
          )}
        </EditDialog>
      )
    case "importVersion":
      return (
        <StyleImportDialog
          guidelineId={editor.guideline.id}
          refreshSession={refreshSession}
          onClose={close}
          onImported={async (versionId) => {
            await refreshLists()
            select(editor.guideline.id, versionId)
            setNotice(t("styleImportSuccess"))
          }}
        />
      )
    case "uploadSource":
      return (
        <EditDialog
          title={t("styleSourceUpload")}
          submitLabel={t("styleSourceSave")}
          conflictMessage={t("styleSourceAlreadyExists")}
          onClose={close}
          onSubmit={(form) =>
            run(async () => {
              const file = form.get("file")
              if (!(file instanceof File) || !file.size) {
                throw new InputError(t("styleImportUnrecognized"))
              }
              if (file.size > 12 * 1024 * 1024) {
                throw new InputError(t("styleImportTooLarge"))
              }
              try {
                await uploadStyleGuidelineVersionSource({
                  path: { guidelineId: editor.guideline.id, versionId: editor.snapshot.version.id },
                  body: { file, edition: textValue(form, "edition") || undefined },
                  throwOnError: true,
                })
              } catch (failure) {
                if (failure instanceof ApiRequestError) {
                  if (failure.status === 409) {
                    await refreshLists()
                  }
                  if ([400, 413, 415, 422].includes(failure.status)) {
                    throw new InputError(
                      apiErrorMessage(failure, {
                        fallback: t("styleImportUnrecognized"),
                        byStatus: {
                          413: t("styleImportTooLarge"),
                          422: t("styleSourceDoesNotMatch"),
                        },
                      }),
                    )
                  }
                }
                throw failure
              }
              await refreshLists()
              setNotice(t("styleSourceSaved"))
            })
          }
        >
          <p>{t("styleSourceUploadHelp", { version: editor.snapshot.version.label })}</p>
          <p>{t("styleImportHelp")}</p>
          <label>
            <FieldLabel required>{t("styleImportFile")}</FieldLabel>
            <input type="file" name="file" accept=".xml,.pdf,application/xml,application/pdf" required />
          </label>
          <label>
            {t("styleImportEdition")}
            <input name="edition" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} />
          </label>
          <p className="hint">{t("styleSourceEditionHelp")}</p>
        </EditDialog>
      )
    case "setDefaultVersion":
      return (
        <EditDialog
          title={t("selectTheDefaultVersion")}
          submitLabel={t("setAsDefault")}
          onClose={close}
          onSubmit={() =>
            run(async () => {
              await setDefaultStyleVersion({
                path: { guidelineId: editor.guideline.id, versionId: editor.version.id },
                throwOnError: true,
              })
              await refreshLists()
              setNotice(
                t("defaultVersionSet", {
                  version: editor.version.label,
                  collection: editor.guideline.name,
                }),
              )
            })
          }
        >
          <p>
            {t("defaultVersionDescription", {
              version: editor.version.label,
              collection: editor.guideline.name,
            })}
          </p>
        </EditDialog>
      )
    case "editVersion":
      return (
        <EditDialog
          title={t("editVersion")}
          onClose={close}
          onSubmit={(form) =>
            run(async () => {
              const { version } = editor.snapshot
              try {
                await saveVersion(editor.guideline.id, editor.snapshot, {
                  label: nameValue(form, "label"),
                  categories: version.categories,
                })
              } catch (failure) {
                if (needsVersionRefresh(failure)) invalidateVersion(version.id)
                throw failure
              }
              await refreshLists()
              setNotice(t("versionUpdated"))
            })
          }
        >
          <label>
            <FieldLabel required>{t("versionName")}</FieldLabel>{" "}
            <input name="label" maxLength={80} required defaultValue={editor.snapshot.version.label} />
          </label>
        </EditDialog>
      )
    case "deleteVersion":
      return (
        <EditDialog
          title={t("deleteVersion")}
          submitLabel={t("deleteVersion")}
          conflictMessage={t("theVersionCannotBeDeletedBecauseACompetitionUses")}
          destructive
          onClose={close}
          onSubmit={() =>
            run(async () => {
              const { guideline, snapshot } = editor
              const versionId = snapshot.version.id
              await deleteStyleGuidelineVersion({
                path: { guidelineId: guideline.id, versionId },
                throwOnError: true,
              })
              select(guideline.id, guideline.versions.find((item) => item.id !== versionId)?.id ?? "")
              await refreshLists()
              setNotice(t("versionDeleted"))
            })
          }
        >
          <p>
            {t("delete")} <strong>{editor.snapshot.version.label}</strong> {t("andAllCategoriesAndStylesInThisVersion")}
          </p>
        </EditDialog>
      )
  }
}
