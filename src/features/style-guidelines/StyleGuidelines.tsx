import { skipToken } from "@reduxjs/toolkit/query"
import { useState } from "react"
import { useDispatch } from "react-redux"
import { useSearchParams } from "react-router"

import {
  AuthRequestError,
  createStyleGuideline,
  createStyleGuidelineVersion,
  deleteStyleGuideline,
  deleteStyleGuidelineVersion,
  setDefaultStyleGuideline,
  setDefaultStyleVersion,
  updateStyleGuideline,
} from "@/api/client"
import type { BeverageType, StyleGuidelineDetails, StyleVersionSummary } from "@/api/generated"
import { t } from "@/i18n/messages"
import { EditDialog, inputBox, nameValue, secondaryButton, textValue } from "@/shared/forms/EditDialog"
import { FieldLabel } from "@/shared/forms/FieldLabel"

import { styleGuidelinesApi, type VersionSnapshot } from "./styleGuidelinesApi"
import { needsVersionRefresh, saveVersion, versionInvalidation } from "./versionChanges"
import { VersionStyles } from "./VersionStyles"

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

type Editor =
  | { kind: "createGuideline" }
  | { kind: "editGuideline" | "deleteGuideline" | "setDefault"; guideline: StyleGuidelineDetails }
  | { kind: "setDefaultVersion"; guideline: StyleGuidelineDetails; version: StyleVersionSummary }
  | { kind: "createVersion"; guideline: StyleGuidelineDetails; source?: VersionSnapshot }
  | { kind: "editVersion" | "deleteVersion"; guideline: StyleGuidelineDetails; snapshot: VersionSnapshot }

const LoadError = ({ retry, children }: { retry: () => void; children: string }) => (
  <div className="my-3 flex flex-wrap items-center gap-3">
    <p className="error" role="alert">
      {children}
    </p>
    <button className={secondaryButton} type="button" onClick={retry}>
      {t("tryAgain")}
    </button>
  </div>
)

export const StyleGuidelines = ({
  isAdmin,
  refreshSession,
}: {
  isAdmin: boolean
  refreshSession: () => Promise<void>
}) => {
  const [editor, setEditor] = useState<Editor>()
  const [notice, setNotice] = useState("")
  const [search, setSearch] = useSearchParams()
  const dispatch = useDispatch()
  const list = styleGuidelinesApi.useStyleGuidelinesQuery()
  const guidelineId = search.get("samling") ?? list.data?.[0]?.id ?? ""
  const guidelineQuery = styleGuidelinesApi.useStyleGuidelineQuery(guidelineId || skipToken)
  const guideline = guidelineQuery.currentData
  const versionId = search.get("versjon") ?? guideline?.versions[0]?.id ?? ""
  const selectedVersion = guideline?.versions.find((version) => version.id === versionId)
  const versionQuery = styleGuidelinesApi.useStyleVersionQuery(
    guideline && versionId ? { guidelineId, versionId } : skipToken,
  )
  const snapshot = versionQuery.currentData

  const select = (nextGuideline: string, nextVersion?: string, style?: string) => {
    const params = new URLSearchParams({ samling: nextGuideline })
    if (nextVersion !== undefined) params.set("versjon", nextVersion)
    if (style) params.set(t("style"), style)
    setSearch(params, { preventScrollReset: true })
  }

  const refreshLists = () => dispatch(styleGuidelinesApi.util.invalidateTags(["StyleGuidelines"]))

  const close = () => setEditor(undefined)

  const run = async (action: () => Promise<void>) => {
    try {
      await action()
    } catch (failure) {
      if (failure instanceof AuthRequestError && (failure.status === 401 || failure.status === 403)) {
        await refreshSession().catch(() => {})
      }
      throw failure
    }
  }

  const renderEditor = () => {
    if (!isAdmin || !editor) return null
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
                select(list.data?.find((item) => item.id !== id)?.id ?? "")
                refreshLists()
                setNotice(t("collectionDeleted"))
              })
            }
          >
            <p>
              {t("delete")} <strong>{editor.guideline.name}</strong>{" "}
              {t("alongWithAllVersionsCategoriesAndStylesInThis")}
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
              {t("delete")} <strong>{editor.snapshot.version.label}</strong>{" "}
              {t("andAllCategoriesAndStylesInThisVersion")}
            </p>
          </EditDialog>
        )
    }
  }

  return (
    <>
      <h1>{t("styleGuidelines")}</h1>
      {isAdmin && (
        <button
          type="button"
          className="primary mb-4 block w-auto!"
          onClick={() => setEditor({ kind: "createGuideline" })}
        >
          {t("createCollection")}
        </button>
      )}
      {notice && <output className="notice mb-3 block">{notice}</output>}
      {list.isLoading && <output>{t("loadingCollections")}</output>}
      {list.isError && <LoadError retry={list.refetch}>{t("couldNotLoadTheCollections")}</LoadError>}
      {list.data?.length === 0 && <p>{t("thereAreNoCollectionsYet")}</p>}
      {list.data && list.data.length > 0 && (
        <div className="grid gap-4 rounded-2xl border border-harbor-200 p-4 sm:grid-cols-2 sm:p-5">
          <div className="min-w-0">
            <label>
              {t("collection")}{" "}
              <select
                className={inputBox}
                value={list.data.some((item) => item.id === guidelineId) ? guidelineId : ""}
                onChange={(event) => {
                  setNotice("")
                  select(event.target.value)
                }}
              >
                <option value="" disabled>
                  {t("selectACollection")}
                </option>
                {list.data.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                    {item.isDefault ? t("default") : ""}
                  </option>
                ))}
              </select>
            </label>
            {isAdmin && guideline && (
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  className={secondaryButton}
                  type="button"
                  onClick={() => setEditor({ kind: "editGuideline", guideline })}
                >
                  {t("editCollection")}
                </button>
                {!guideline.isDefault && (
                  <button
                    className={secondaryButton}
                    type="button"
                    onClick={() => setEditor({ kind: "setDefault", guideline })}
                  >
                    {t("setAsDefaultCollection")}
                  </button>
                )}
                <button
                  className="error px-2 underline"
                  type="button"
                  onClick={() => setEditor({ kind: "deleteGuideline", guideline })}
                >
                  {t("deleteCollection")}
                </button>
              </div>
            )}
          </div>
          <div className="min-w-0">
            <label>
              {t("version")}{" "}
              <select
                className={inputBox}
                value={selectedVersion?.id ?? ""}
                disabled={!guideline?.versions.length}
                onChange={(event) => {
                  setNotice("")
                  select(guidelineId, event.target.value)
                }}
              >
                <option value="" disabled>
                  {guideline && guideline.versions.length === 0 ? t("noVersions") : t("selectAVersion")}
                </option>
                {guideline?.versions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                    {item.isDefault ? t("default") : ""}
                  </option>
                ))}
              </select>
            </label>
            {isAdmin && guideline && (
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  className={secondaryButton}
                  onClick={() => setEditor({ kind: "createVersion", guideline, source: snapshot })}
                >
                  {t("createVersion")}
                </button>
                {selectedVersion && !selectedVersion.isDefault && (
                  <button
                    type="button"
                    className={secondaryButton}
                    onClick={() => setEditor({ kind: "setDefaultVersion", guideline, version: selectedVersion })}
                  >
                    {t("setAsDefaultVersion")}
                  </button>
                )}
                {snapshot && (
                  <>
                    <button
                      type="button"
                      className={secondaryButton}
                      onClick={() => setEditor({ kind: "editVersion", guideline, snapshot })}
                    >
                      {t("editVersion")}
                    </button>
                    <button
                      type="button"
                      className="error px-2 underline"
                      onClick={() => setEditor({ kind: "deleteVersion", guideline, snapshot })}
                    >
                      {t("deleteVersion")}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      {guidelineId && !guideline && guidelineQuery.isFetching && (
        <output className="mt-4 block">{t("loadingCollection")}</output>
      )}
      {guidelineQuery.isError && <LoadError retry={guidelineQuery.refetch}>{t("couldNotLoadTheCollection")}</LoadError>}
      {versionId && !snapshot && versionQuery.isFetching && (
        <output className="mt-4 block">{t("loadingVersion")}</output>
      )}
      {versionQuery.isError && <LoadError retry={versionQuery.refetch}>{t("couldNotLoadTheVersion")}</LoadError>}
      {snapshot && (
        <VersionStyles
          key={snapshot.version.id}
          guidelineId={guidelineId}
          snapshot={snapshot}
          isAdmin={isAdmin}
          selected={search.get(t("style")) ?? ""}
          onSelection={(style) => select(guidelineId, versionId, style)}
          onSaved={setNotice}
          refreshSession={refreshSession}
        />
      )}
      {renderEditor()}
    </>
  )
}
