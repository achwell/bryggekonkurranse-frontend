import { AuthRequestError, updateStyleGuidelineVersion } from "@/api/client"
import type { StyleCategoryData, StyleVersionWrite } from "@/api/generated"
import { t } from "@/i18n/messages"
import { InputError } from "@/shared/forms/EditDialog"

import { styleGuidelinesApi, type VersionSnapshot } from "./styleGuidelinesApi"

export const saveVersion = async (guidelineId: string, snapshot: VersionSnapshot, body: StyleVersionWrite) => {
  if (!snapshot.etag) throw new InputError(t("reloadTheVersionBeforeSaving"))
  await updateStyleGuidelineVersion({
    path: { guidelineId, versionId: snapshot.version.id },
    headers: { "If-Match": snapshot.etag },
    body,
    throwOnError: true,
  })
}

export const versionInvalidation = (versionId: string) =>
  styleGuidelinesApi.util.invalidateTags([{ type: "StyleGuidelines", id: versionId }])

export const needsVersionRefresh = (failure: unknown) =>
  failure instanceof AuthRequestError && (failure.status === 404 || failure.status === 412)

export const withoutStyle = (category: StyleCategoryData, code: string) => ({
  ...category,
  styles: category.styles.filter((style) => style.code !== code),
})
