import {
    AuthRequestError, createStyleGuideline, createStyleGuidelineVersion, deleteStyleGuideline, deleteStyleGuidelineVersion, setDefaultStyleGuideline, setDefaultStyleVersion, updateStyleGuideline,
    uploadStyleGuidelineVersionSource
} from "@/api/client";
import { refreshSessionOnError } from "@/features/auth/sessionErrors";
import { t } from "@/i18n/messages";
import { EditDialog, inputBox, InputError, nameValue, textValue } from "@/shared/forms/EditDialog";
import { FieldLabel } from "@/shared/forms/FieldLabel";
import type { BeverageType, StyleGuidelineDetails, StyleVersionSummary, VersionSnapshot } from "@/types";
import { useDispatch } from "react-redux";

import { styleGuidelinesApi } from "./styleGuidelinesApi";
import { StyleImportDialog } from "./StyleImportDialog";
import { needsVersionRefresh, saveVersion, versionInvalidation } from "./versionChanges";

const BeverageTypeField = ({ value = "BEER" }: { value?: BeverageType }) => (
  <label>
    <FieldLabel required>{t("beverageType")}</FieldLabel>{" "}
    <select className={inputBox} name="beverageType" defaultValue={value} required>
      <option value="BEER">{t("beer")}</option>
      <option value="MEAD">{t("mead")}</option>
      <option value="CIDER">{t("pages")}</option>
    </select>
  </label>
)

export type StyleGuidelineAdminAction =
  | { kind: "createGuideline" }
  | { kind: "editGuideline" | "deleteGuideline" | "setDefault"; guideline: StyleGuidelineDetails }
  | { kind: "setDefaultVersion"; guideline: StyleGuidelineDetails; version: StyleVersionSummary }
  | { kind: "createVersion"; guideline: StyleGuidelineDetails; source?: VersionSnapshot }
    | {kind: "importVersion"; guideline: StyleGuidelineDetails}
    | {kind: "uploadSource"; guideline: StyleGuidelineDetails; snapshot: VersionSnapshot}
  | { kind: "editVersion" | "deleteVersion"; guideline: StyleGuidelineDetails; snapshot: VersionSnapshot }

type StyleGuidelineAdminDialogProps = {
  editor: StyleGuidelineAdminAction
  guidelines?: readonly { id: string }[]
  select: (guidelineId: string, versionId?: string) => void
  setNotice: (message: string) => void
  close: () => void
  refreshSession: () => Promise<void>
}

export const StyleGuidelineAdminDialog = ({
  editor,
  guidelines,
  select,
  setNotice,
  close,
  refreshSession,
}: StyleGuidelineAdminDialogProps) => {
  const dispatch = useDispatch()
  const refreshLists = () => dispatch(styleGuidelinesApi.util.invalidateTags(["StyleGuidelines"]))

  const run = async (action: () => Promise<void>) => {
    try {
      await action()
    } catch (failure) {
      await refreshSessionOnError(failure, refreshSession)
      throw failure
    }
  }

  switch (editor.kind) {
    case "createGuideline":
      return (
        <EditDialog
          title={t("createCollection")}
          onClose={close}
          onSubmit={(form) =>
            run(async () => {
              const { data } = await createStyleGuideline({
                body: {
                  name: nameValue(form, "name"),
                  beverageType: textValue(form, "beverageType") as BeverageType,
                },
                throwOnError: true,
              })
              refreshLists()
              select(data.id)
              setNotice(t("collectionCreated"))
            })
          }
        >
          <label>
            <FieldLabel required>{t("collectionName")}</FieldLabel> <input name="name" maxLength={160} required />
          </label>
          <BeverageTypeField />
        </EditDialog>
      )
    case "setDefault":
      return (
        <EditDialog
          title={t("selectTheDefaultCollection")}
          submitLabel={t("setAsDefault")}
          onClose={close}
          onSubmit={() =>
            run(async () => {
              await setDefaultStyleGuideline({
                path: { guidelineId: editor.guideline.id },
                throwOnError: true,
              })
              refreshLists()
              setNotice(t("defaultCollectionSet", { name: editor.guideline.name }))
            })
          }
        >
          <p>{t("defaultCollectionDescription", { collection: editor.guideline.name })}</p>
        </EditDialog>
      )
    case "editGuideline":
      return (
        <EditDialog
          title={t("editCollection")}
          onClose={close}
          onSubmit={(form) =>
            run(async () => {
              await updateStyleGuideline({
                path: { guidelineId: editor.guideline.id },
                body: {
                  name: nameValue(form, "name"),
                  beverageType: textValue(form, "beverageType") as BeverageType,
                },
                throwOnError: true,
              })
              refreshLists()
              setNotice(t("collectionUpdated"))
            })
          }
        >
          <label>
            <FieldLabel required>{t("collectionName")}</FieldLabel>{" "}
            <input name="name" maxLength={160} required defaultValue={editor.guideline.name} />
          </label>
          <BeverageTypeField value={editor.guideline.beverageType} />
        </EditDialog>
      )
    case "deleteGuideline":
      return (
        <EditDialog
          title={t("deleteCollection")}
          submitLabel={t("deleteCollection")}
          conflictMessage={t("theCollectionCannotBeDeletedBecauseACompetitionUses")}
          destructive
          onClose={close}
          onSubmit={() =>
            run(async () => {
              const id = editor.guideline.id
              await deleteStyleGuideline({ path: { guidelineId: id }, throwOnError: true })
              select(guidelines?.find((item) => item.id !== id)?.id ?? "")
              refreshLists()
              setNotice(t("collectionDeleted"))
            })
          }
        >
          <p>
            {t("delete")} <strong>{editor.guideline.name}</strong> {t("alongWithAllVersionsCategoriesAndStylesInThis")}
          </p>
        </EditDialog>
      )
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
              refreshLists()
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
                  onImported={(versionId) => {
                      refreshLists();
                      select(editor.guideline.id, versionId);
                      setNotice(t("styleImportSuccess"));
                  }}
              />
          );
      case "uploadSource":
          return (
              <EditDialog
                  title={t("styleSourceUpload")}
                  submitLabel={t("styleSourceSave")}
                  conflictMessage={t("styleSourceAlreadyExists")}
                  onClose={close}
                  onSubmit={(form) =>
                      run(async () => {
                          const file = form.get("file");
                          if (!(file instanceof File) || !file.size) {
                              throw new InputError(t("styleImportUnrecognized"));
                          }
                          if (file.size > 12 * 1024 * 1024) {
                              throw new InputError(t("styleImportTooLarge"));
                          }
                          try {
                              await uploadStyleGuidelineVersionSource({
                                  path: { guidelineId: editor.guideline.id, versionId: editor.snapshot.version.id },
                                  body: { file, edition: textValue(form, "edition") || undefined },
                                  throwOnError: true
                              });
                          } catch (failure) {
                              if (failure instanceof AuthRequestError) {
                                  if (failure.status === 409) {
                                      refreshLists();
                                  }
                                  if (failure.status === 422) {
                                      throw new InputError(t("styleSourceDoesNotMatch"));
                                  }
                                  if ([400, 415].includes(failure.status)) {
                                      throw new InputError(t("styleImportUnrecognized"));
                                  }
                                  if (failure.status === 413) {
                                      throw new InputError(t("styleImportTooLarge"));
                                  }
                              }
                              throw failure;
                          }
                          refreshLists();
                          setNotice(t("styleSourceSaved"));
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
              refreshLists()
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
                if (needsVersionRefresh(failure)) dispatch(versionInvalidation(version.id))
                throw failure
              }
              refreshLists()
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
              refreshLists()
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
