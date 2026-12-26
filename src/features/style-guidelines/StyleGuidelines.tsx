import { useState } from "react"
import { useSearchParams } from "react-router"

import { t } from "@/i18n/messages"
import { primaryButton } from "@/shared/buttonStyles"
import { LoadError } from "@/shared/LoadError"

import { CompareStyleVersions } from "./CompareStyleVersions"
import { GuidelineSelectors } from "./GuidelineSelectors"
import { type StyleGuidelineAdminAction, StyleGuidelineAdminDialog } from "./StyleGuidelineAdminDialog"
import { useStyleGuidelineQuery, useStyleGuidelinesQuery, useStyleVersionQuery } from "./styleGuidelinesApi"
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
  const [retryingList, setRetryingList] = useState(false)
  const [retryingGuideline, setRetryingGuideline] = useState(false)
  const [retryingVersion, setRetryingVersion] = useState(false)
  const [search, setSearch] = useSearchParams()
  const list = useStyleGuidelinesQuery()
  const guidelineId = search.get("samling") ?? list.data?.[0]?.id ?? ""
  const sortedGuidelines = list.data
    ?.slice()
    .sort((left, right) => left.name.localeCompare(right.name, "nb", { sensitivity: "base" }))
  const guidelineQuery = useStyleGuidelineQuery(guidelineId || undefined)
  const guideline = guidelineQuery.data
  const versionId = search.get("versjon") ?? guideline?.versions[0]?.id ?? ""
  const selectedVersion = guideline?.versions.find((version) => version.id === versionId)
  const versionQuery = useStyleVersionQuery(guideline && versionId ? { guidelineId, versionId } : undefined)
  const snapshot = versionQuery.data

  const retryList = async () => {
    setRetryingList(true)
    try {
      await list.refetch()
    } finally {
      setRetryingList(false)
    }
  }
  const retryGuideline = async () => {
    setRetryingGuideline(true)
    try {
      await guidelineQuery.refetch()
    } finally {
      setRetryingGuideline(false)
    }
  }
  const retryVersion = async () => {
    setRetryingVersion(true)
    try {
      await versionQuery.refetch()
    } finally {
      setRetryingVersion(false)
    }
  }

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
      {list.isFetching && (
        <output role="status" aria-live="polite" className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="size-4 animate-spin rounded-full border-2 border-line-control border-t-malt-400"
          />
          {t("loadingCollections")}
        </output>
      )}
      {(list.isError || retryingList) && (
        <LoadError
          className="my-3 flex flex-wrap items-center gap-3"
          retry={() => void retryList()}
          disabled={list.isFetching || retryingList}
        >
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
        <output role="status" aria-live="polite" className="mt-4 inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="size-4 animate-spin rounded-full border-2 border-line-control border-t-malt-400"
          />
          {t("loadingCollection")}
        </output>
      )}
      {(guidelineQuery.isError || retryingGuideline) && (
        <LoadError
          className="my-3 flex flex-wrap items-center gap-3"
          retry={() => void retryGuideline()}
          disabled={guidelineQuery.isFetching || retryingGuideline}
        >
          {t("couldNotLoadTheCollection")}
        </LoadError>
      )}
      {versionId && !snapshot && versionQuery.isFetching && (
        <output role="status" aria-live="polite" className="mt-4 inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="size-4 animate-spin rounded-full border-2 border-line-control border-t-malt-400"
          />
          {t("loadingVersion")}
        </output>
      )}
      {(versionQuery.isError || retryingVersion) && (
        <LoadError
          className="my-3 flex flex-wrap items-center gap-3"
          retry={() => void retryVersion()}
          disabled={versionQuery.isFetching || retryingVersion}
        >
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
