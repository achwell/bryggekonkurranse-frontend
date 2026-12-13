import { skipToken } from "@reduxjs/toolkit/query"
import { useState } from "react"
import { useSearchParams } from "react-router"

import { t } from "@/i18n/messages"
import { dangerButton, primaryButton, secondaryButton } from "@/shared/buttonStyles"
import { inputBox } from "@/shared/forms/EditDialog"
import { LoadError } from "@/shared/LoadError"

import { CompareStyleVersions } from "./CompareStyleVersions"
import { type StyleGuidelineAdminAction, StyleGuidelineAdminDialog } from "./StyleGuidelineAdminDialog"
import { styleGuidelinesApi } from "./styleGuidelinesApi"
import { VersionStyles } from "./VersionStyles"

export const StyleGuidelines = ({
  isAdmin,
  refreshSession,
}: {
  isAdmin: boolean
  refreshSession: () => Promise<void>
}) => {
  const [editor, setEditor] = useState<StyleGuidelineAdminAction>()
  const [notice, setNotice] = useState("")
  const [search, setSearch] = useSearchParams()
  const list = styleGuidelinesApi.useStyleGuidelinesQuery()
  const guidelineId = search.get("samling") ?? list.data?.[0]?.id ?? ""
  const sortedGuidelines = list.data
    ?.slice()
    .sort((left, right) => left.name.localeCompare(right.name, "nb", { sensitivity: "base" }))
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
    if (style) params.set("stil", style)
    if (nextGuideline === guidelineId) {
      for (const key of ["fra", "til"]) {
        const value = search.get(key)
        if (value) {
          params.set(key, value)
        }
      }
    }
    setSearch(params, { preventScrollReset: true })
  }

  return (
    <>
      <h1>{t("styleGuidelines")}</h1>
      {isAdmin && (
        <button
          type="button"
          className={`${primaryButton} mb-4 block`}
          onClick={() => setEditor({ kind: "createGuideline" })}
        >
          {t("createCollection")}
        </button>
      )}
      {notice && <output className="notice mb-3 block">{notice}</output>}
      {list.isLoading && <output>{t("loadingCollections")}</output>}
      {list.isError && (
        <LoadError className="my-3 flex flex-wrap items-center gap-3" retry={list.refetch}>
          {t("couldNotLoadTheCollections")}
        </LoadError>
      )}
      {list.data?.length === 0 && <p>{t("thereAreNoCollectionsYet")}</p>}
      {list.data && list.data.length > 0 && (
        <div className="grid gap-4 rounded-lg border border-line-subtle p-4 sm:grid-cols-2 sm:p-5">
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
                {sortedGuidelines?.map((item) => (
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
                  className={dangerButton}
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
                <button
                  type="button"
                  className={secondaryButton}
                  onClick={() => setEditor({ kind: "importVersion", guideline })}
                >
                  {t("importStyleVersion")}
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
                    {selectedVersion && !selectedVersion.hasOriginalSource && (
                      <button
                        type="button"
                        className={secondaryButton}
                        onClick={() => setEditor({ kind: "uploadSource", guideline, snapshot })}
                      >
                        {t("styleSourceUpload")}
                      </button>
                    )}
                    <button
                      type="button"
                      className={secondaryButton}
                      onClick={() => setEditor({ kind: "editVersion", guideline, snapshot })}
                    >
                      {t("editVersion")}
                    </button>
                    <button
                      type="button"
                      className={dangerButton}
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
      {guideline && guideline.versions.length > 1 && (
        <div className="my-4">
          <CompareStyleVersions key={guideline.id} guideline={guideline} selectedVersionId={selectedVersion?.id} />
        </div>
      )}
      {guidelineId && !guideline && guidelineQuery.isFetching && (
        <output className="mt-4 block">{t("loadingCollection")}</output>
      )}
      {guidelineQuery.isError && (
        <LoadError className="my-3 flex flex-wrap items-center gap-3" retry={guidelineQuery.refetch}>
          {t("couldNotLoadTheCollection")}
        </LoadError>
      )}
      {versionId && !snapshot && versionQuery.isFetching && (
        <output className="mt-4 block">{t("loadingVersion")}</output>
      )}
      {versionQuery.isError && (
        <LoadError className="my-3 flex flex-wrap items-center gap-3" retry={versionQuery.refetch}>
          {t("couldNotLoadTheVersion")}
        </LoadError>
      )}
      {snapshot && (
        <VersionStyles
          key={snapshot.version.id}
          guidelineId={guidelineId}
          snapshot={snapshot}
          isAdmin={isAdmin}
          selected={search.get("stil") ?? search.get("style") ?? ""}
          onSelection={(style) => select(guidelineId, versionId, style)}
          onSaved={setNotice}
          refreshSession={refreshSession}
        />
      )}
      {isAdmin && editor && (
        <StyleGuidelineAdminDialog
          editor={editor}
          guidelines={list.data}
          select={select}
          setNotice={setNotice}
          close={() => setEditor(undefined)}
          refreshSession={refreshSession}
        />
      )}
    </>
  )
}
