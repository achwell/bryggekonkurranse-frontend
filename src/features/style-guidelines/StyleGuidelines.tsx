import { skipToken } from "@reduxjs/toolkit/query"
import { useState } from "react"
import { useSearchParams } from "react-router"

import { t } from "@/i18n/messages"
import { primaryButton } from "@/shared/buttonStyles"
import { LoadError } from "@/shared/LoadError"

import { CompareStyleVersions } from "./CompareStyleVersions"
import { GuidelineSelectors } from "./GuidelineSelectors"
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
        <GuidelineSelectors
          guidelines={sortedGuidelines ?? []}
          guideline={guideline}
          guidelineId={guidelineId}
          selectedVersion={selectedVersion}
          snapshot={snapshot}
          isAdmin={isAdmin}
          onSelect={select}
          onNoticeClear={() => setNotice("")}
          onEdit={setEditor}
        />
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
