import { getCompetitionOrganizers, listCompetitions } from "@/api/client"
import { client } from "@/api/generated/client.gen"
import { authApi, queryError } from "@/features/auth/sessionApi"
import type { CompetitionDetails, CompetitionOrganizers, PagedList } from "@/types"

export const {
  useCompetitionsQuery,
  useCompetitionsPageQuery,
  useCompetitionByIdQuery,
  useCompetitionOrganizersQuery,
  useJudgeAssignmentCompetitionIdsQuery,
} = authApi.injectEndpoints({
  endpoints: (build) => ({
    competitions: build.query<CompetitionDetails[], string | undefined>({
      queryFn: async (organizationId, { signal }) => {
        try {
          const { data } = await listCompetitions({
            query: organizationId ? { organizationId } : {},
            cache: "no-store",
            signal,
            throwOnError: true,
          })
          return { data }
        } catch (failure) {
          return { error: queryError(failure) }
        }
      },
      keepUnusedDataFor: 0,
      providesTags: ["Competitions"],
    }),
    competitionsPage: build.query<
      PagedList<CompetitionDetails>,
      {
        organizationId?: string
        page: number
        size?: number
        archived: boolean
        search: string
        sort: string
        direction: string
      }
    >({
      queryFn: async (arg, { signal }) => {
        try {
          const query = new URLSearchParams({
            page: String(arg.page),
            size: String(arg.size ?? 10),
            archived: String(arg.archived),
            search: arg.search,
            sort: arg.sort,
            direction: arg.direction,
          })
          if (arg.organizationId) query.set("organizationId", arg.organizationId)
          const response = await client.get({
            url: `/api/v1/competitions/page?${query}`,
            signal,
            cache: "no-store",
            throwOnError: true,
          })
          return { data: response.data as PagedList<CompetitionDetails> }
        } catch (failure) {
          return { error: queryError(failure) }
        }
      },
      keepUnusedDataFor: 0,
      providesTags: ["Competitions"],
    }),
    competitionById: build.query<CompetitionDetails, string>({
      queryFn: async (id, { signal }) => {
        try {
          const response = await client.get({
            url: `/api/v1/competitions/${id}`,
            signal,
            cache: "no-store",
            throwOnError: true,
          })
          return { data: response.data as CompetitionDetails }
        } catch (failure) {
          return { error: queryError(failure) }
        }
      },
      keepUnusedDataFor: 0,
    }),
    competitionOrganizers: build.query<CompetitionOrganizers, string>({
      queryFn: async (id, { signal }) => {
        try {
          const { data } = await getCompetitionOrganizers({
            path: { id },
            cache: "no-store",
            signal,
            throwOnError: true,
          })
          return { data }
        } catch (failure) {
          return { error: queryError(failure) }
        }
      },
      keepUnusedDataFor: 0,
    }),
    judgeAssignmentCompetitionIds: build.query<string[], void>({
      queryFn: async (_arg, { signal }) => {
        try {
          const response = await client.get({
            url: "/api/v1/competitions/my-judge-assignments",
            signal,
            cache: "no-store",
            throwOnError: true,
          })
          return { data: response.data as string[] }
        } catch (failure) {
          return { error: queryError(failure) }
        }
      },
      keepUnusedDataFor: 0,
    }),
  }),
})
