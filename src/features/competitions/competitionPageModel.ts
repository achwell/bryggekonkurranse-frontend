import type { CompetitionDetails, Profile } from "@/types"

import { resolveCompetitionPageView, type CompetitionPageView } from "./competitionPageView"

export const filterJudgeAssignmentCompetitions = (competitions: CompetitionDetails[], assignmentIds?: string[]) =>
  competitions.filter(({ id }) => assignmentIds?.includes(id))

export type CompetitionPageModel =
  | { status: "loading"; refetch: () => unknown; profile: Profile; refreshSession: () => Promise<void> }
  | { status: "error"; refetch: () => unknown; profile: Profile; refreshSession: () => Promise<void> }
  | {
      status: "ready"
      refetch: () => unknown
      profile: Profile
      refreshSession: () => Promise<void>
      competitions: CompetitionDetails[]
      totalItems: number
      page: number
      totalPages: number
      isFetching: boolean
      isError: boolean
      view: CompetitionPageView
      ownEntryIds?: string[]
      ownEntriesLoading: boolean
      ownEntriesError: boolean
      retryOwnEntries: () => unknown
    }

export const createCompetitionPageModel = ({
  isLoading,
  isError,
  competitions,
  requestedId,
  totalItems = competitions?.length ?? 0,
  page = 0,
  totalPages = 1,
  isFetching = false,
  listIsError = false,
  ownEntryIds,
  ownEntriesLoading,
  ownEntriesError,
  retryOwnEntries,
  refetch,
  profile,
  refreshSession,
}: {
  isLoading: boolean
  isError: boolean
  competitions?: CompetitionDetails[]
  requestedId: string | null
  totalItems?: number
  page?: number
  totalPages?: number
  isFetching?: boolean
  listIsError?: boolean
  ownEntryIds?: string[]
  ownEntriesLoading: boolean
  ownEntriesError: boolean
  retryOwnEntries: () => unknown
  refetch: () => unknown
  profile: Profile
  refreshSession: () => Promise<void>
}): CompetitionPageModel => {
  const context = { refetch, profile, refreshSession }
  if (isLoading) return { ...context, status: "loading" }
  if (isError || !competitions) {
    if (!requestedId && isError && !competitions) {
      return {
        ...context,
        status: "ready",
        competitions: [],
        totalItems: 0,
        page: 0,
        totalPages: 0,
        isFetching: false,
        isError: true,
        view: { kind: "list" },
        ownEntriesLoading: false,
        ownEntriesError: false,
        retryOwnEntries: () => undefined,
      }
    }
    return { ...context, status: "error" }
  }

  return {
    ...context,
    status: "ready",
    competitions,
    totalItems,
    page,
    totalPages,
    isFetching,
    isError: listIsError,
    view: resolveCompetitionPageView(competitions, requestedId),
    ownEntryIds,
    ownEntriesLoading,
    ownEntriesError,
    retryOwnEntries,
  }
}
