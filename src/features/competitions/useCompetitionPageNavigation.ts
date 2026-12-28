import { useCompetitionListReturn } from "./useCompetitionListReturn"
import type { CompetitionPageView } from "./useCompetitionPage"

export const useCompetitionPageNavigation = (view: CompetitionPageView, isFetching = false) => {
  let selectedId: string | null = null
  if (view.kind === "detail") selectedId = view.competition.id
  else if (view.kind === "notFound") selectedId = view.competitionId
  const { listRef, returnToList } = useCompetitionListReturn(selectedId, isFetching)

  return {
    listRef,
    onBack: () => view.kind === "detail" && returnToList(view.competition.id),
  }
}
