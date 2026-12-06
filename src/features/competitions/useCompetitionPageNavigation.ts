import type { CompetitionPageView } from "./useCompetitionPage"
import { useCompetitionListReturn } from "./useCompetitionListReturn"

export const useCompetitionPageNavigation = (view: CompetitionPageView) => {
  const selectedId = view.kind === "detail" ? view.competition.id : view.kind === "notFound" ? view.competitionId : null
  const { listRef, returnToList } = useCompetitionListReturn(selectedId)

  return {
    listRef,
    onBack: () => view.kind === "detail" && returnToList(view.competition.id),
  }
}
