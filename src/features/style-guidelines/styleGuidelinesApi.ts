import { useQuery } from "@tanstack/react-query"

import { getStyleGuideline, getStyleGuidelineVersion, listStyleGuidelines } from "@/api/client"
import type { StyleGuidelineDetails, StyleGuidelineSummary, VersionPath, VersionSnapshot } from "@/types"

const styleGuidelineStaleTime = 60 * 1000

export const styleGuidelineKeys = {
  all: ["style-guidelines"] as const,
  lists: () => [...styleGuidelineKeys.all, "list"] as const,
  details: () => [...styleGuidelineKeys.all, "detail"] as const,
  detail: (guidelineId: string) => [...styleGuidelineKeys.details(), guidelineId] as const,
  options: () => [...styleGuidelineKeys.all, "options"] as const,
  versions: () => [...styleGuidelineKeys.all, "version"] as const,
  version: ({ guidelineId, versionId }: VersionPath) =>
    [...styleGuidelineKeys.versions(), guidelineId, versionId] as const,
}

export const useStyleGuidelinesQuery = () =>
  useQuery({
    queryKey: styleGuidelineKeys.lists(),
    staleTime: styleGuidelineStaleTime,
    queryFn: async ({ signal }): Promise<StyleGuidelineSummary[]> =>
      (await listStyleGuidelines({ cache: "no-store", signal, throwOnError: true })).data,
  })

export const useStyleGuidelineQuery = (guidelineId: string | undefined) =>
  useQuery({
    queryKey: styleGuidelineKeys.detail(guidelineId ?? ""),
    staleTime: styleGuidelineStaleTime,
    enabled: Boolean(guidelineId),
    queryFn: async ({ signal }): Promise<StyleGuidelineDetails> =>
      (
        await getStyleGuideline({
          path: { guidelineId: guidelineId! },
          cache: "no-store",
          signal,
          throwOnError: true,
        })
      ).data,
  })

export const useStyleGuidelineOptionsQuery = () =>
  useQuery({
    queryKey: styleGuidelineKeys.options(),
    staleTime: styleGuidelineStaleTime,
    queryFn: async ({ signal }): Promise<StyleGuidelineDetails[]> => {
      const options = { cache: "no-store", signal, throwOnError: true } as const
      const { data } = await listStyleGuidelines(options)
      return Promise.all(
        data.map(async ({ id }) => (await getStyleGuideline({ ...options, path: { guidelineId: id } })).data),
      )
    },
  })

export const useStyleVersionQuery = (path: VersionPath | undefined) =>
  useQuery({
    queryKey: styleGuidelineKeys.version(path ?? { guidelineId: "", versionId: "" }),
    staleTime: styleGuidelineStaleTime,
    enabled: Boolean(path),
    queryFn: async ({ signal }): Promise<VersionSnapshot> => {
      const { data, response } = await getStyleGuidelineVersion({
        path: path!,
        cache: "no-store",
        signal,
        throwOnError: true,
      })
      return { version: data, etag: response.headers.get("ETag") ?? "" }
    },
  })
