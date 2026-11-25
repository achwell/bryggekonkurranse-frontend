import type { FetchBaseQueryError } from "@reduxjs/toolkit/query"

import { getStyleGuideline, getStyleGuidelineVersion, listStyleGuidelines } from "@/api/client"
import type { StyleGuidelineDetails, StyleGuidelineSummary, StyleVersionDetails } from "@/api/generated"
import { authApi, queryError } from "@/features/auth/sessionApi"

export type VersionPath = { guidelineId: string; versionId: string }
export type VersionSnapshot = { version: StyleVersionDetails; etag: string }

const runQuery = async <T>(request: () => Promise<T>): Promise<{ data: T } | { error: FetchBaseQueryError }> => {
  try {
    return { data: await request() }
  } catch (failure) {
    return { error: queryError(failure) }
  }
}

export const styleGuidelinesApi = authApi.enhanceEndpoints({ addTagTypes: ["StyleGuidelines"] }).injectEndpoints({
  endpoints: (build) => ({
    styleGuidelines: build.query<StyleGuidelineSummary[], void>({
      queryFn: (_arg, { signal }) =>
        runQuery(async () => (await listStyleGuidelines({ cache: "no-store", signal, throwOnError: true })).data),
      providesTags: ["StyleGuidelines"],
      keepUnusedDataFor: 0,
    }),
    styleGuideline: build.query<StyleGuidelineDetails, string>({
      queryFn: (guidelineId, { signal }) =>
        runQuery(
          async () =>
            (
              await getStyleGuideline({
                path: { guidelineId },
                cache: "no-store",
                signal,
                throwOnError: true,
              })
            ).data,
        ),
      providesTags: ["StyleGuidelines"],
      keepUnusedDataFor: 0,
    }),
    styleGuidelineOptions: build.query<StyleGuidelineDetails[], void>({
      queryFn: (_arg, { signal }) =>
        runQuery(async () => {
          const options = { cache: "no-store", signal, throwOnError: true } as const
          const { data } = await listStyleGuidelines(options)
          return Promise.all(
            data.map(async ({ id }) => (await getStyleGuideline({ ...options, path: { guidelineId: id } })).data),
          )
        }),
      providesTags: ["StyleGuidelines"],
      keepUnusedDataFor: 0,
    }),
    styleVersion: build.query<VersionSnapshot, VersionPath>({
      queryFn: (path, { signal }) =>
        runQuery(async () => {
          const { data, response } = await getStyleGuidelineVersion({
            path,
            cache: "no-store",
            signal,
            throwOnError: true,
          })
          return { version: data, etag: response.headers.get("ETag") ?? "" }
        }),
      providesTags: (_data, _error, { versionId }) => [{ type: "StyleGuidelines", id: versionId }],
      keepUnusedDataFor: 0,
    }),
  }),
})
