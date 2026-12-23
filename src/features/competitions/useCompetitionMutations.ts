import { useNavigate, useSearchParams } from "react-router"
import { useQueryClient } from "@tanstack/react-query"

import {
  ApiRequestError,
  createCompetition,
  deleteCompetition,
  updateCompetition,
  updateCompetitionOrganizers,
} from "@/api/client"
import { refreshSessionOnError } from "@/features/auth/sessionErrors"
import { invalidateCompetitionResults } from "@/features/results/resultsApi"
import { t } from "@/i18n/messages"
import type { CompetitionDetails, CompetitionWrite } from "@/types"

import { competitionLink } from "./CompetitionTable"
import { useCompetitionsList } from "./useCompetitionsList"
import { invalidateCompetitionPages } from "./competitionsApi"

export const useCompetitionMutations = (refreshSession: () => Promise<void>, onNotice: (notice: string) => void) => {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [search] = useSearchParams()
  const { refetch } = useCompetitionsList()

  const run = async (action: () => Promise<void>) => {
    try {
      await action()
    } catch (failure) {
      await refreshSessionOnError(failure, refreshSession)
      if (failure instanceof ApiRequestError && failure.status === 404) void refetch()
      throw failure
    }
  }

  const create = (body: CompetitionWrite) =>
    run(async () => {
      const { data } = await createCompetition({ body, throwOnError: true })
      await refetch()
      await invalidateCompetitionPages(queryClient)
      void navigate(competitionLink(data.id, search), { preventScrollReset: true })
      onNotice(t("competitionCreated"))
    })

  const update = (competition: CompetitionDetails, body: CompetitionWrite) =>
    run(async () => {
      await updateCompetition({ path: { id: competition.id }, body, throwOnError: true })
      await invalidateCompetitionResults(queryClient, competition.id)
      await refetch()
      await invalidateCompetitionPages(queryClient)
      onNotice(t("competitionUpdated"))
    })

  const updateOrganizers = (competitionId: string, organizerIds: string[]) =>
    run(async () => {
      await updateCompetitionOrganizers({ path: { id: competitionId }, body: { organizerIds }, throwOnError: true })
      await refetch()
      await invalidateCompetitionPages(queryClient)
      onNotice(t("organizersUpdated"))
    })

  const remove = (competition: CompetitionDetails) =>
    run(async () => {
      await deleteCompetition({ path: { id: competition.id }, throwOnError: true })
      await refetch()
      await invalidateCompetitionPages(queryClient)
      void navigate(competitionLink(null, search), { preventScrollReset: true })
      onNotice(t("competitionDeleted"))
    })

  return { create, update, updateOrganizers, remove }
}
