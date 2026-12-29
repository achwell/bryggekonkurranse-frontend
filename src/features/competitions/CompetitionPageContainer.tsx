import { t } from "@/i18n/messages"
import { QueryStatus } from "@/shared/QueryStatus"

import { CompetitionPageContent } from "./CompetitionPageContent"
import { CompetitionWorkspace, type CompetitionWorkspaceContext } from "./CompetitionWorkspace"
import type { CompetitionPageModel, CompetitionPageView } from "./useCompetitionPage"
import { useCompetitionPageNavigation } from "./useCompetitionPageNavigation"

export const CompetitionPageContainer = ({
  model,
  onNotice,
  judgeAssignmentsError = false,
}: {
  model: CompetitionPageModel
  onNotice: (notice: string) => void
  judgeAssignmentsError?: boolean
}) => {
  const view: CompetitionPageView = model.status === "ready" ? model.view : { kind: "list" }
  const isReturningToLoadingList =
    model.status === "loading" || (model.status === "ready" && model.view.kind === "list" && model.isFetching)
  const { listRef, onBack } = useCompetitionPageNavigation(view, isReturningToLoadingList)

  switch (model.status) {
    case "loading":
    case "error":
      return (
        <QueryStatus
          isError={model.status === "error"}
          isFetching={model.status === "loading"}
          retry={model.refetch}
          loadingMessage={t("loadingCompetitions")}
        >
          {t("couldNotLoadCompetitions")}
        </QueryStatus>
      )
    case "ready": {
      const workspaceContext: CompetitionWorkspaceContext = {
        view: model.view,
        ownEntryIds: model.ownEntryIds,
        onBack,
        profile: model.profile,
        refreshSession: model.refreshSession,
      }

      return (
        <>
          <CompetitionPageContent
            model={model}
            listRef={listRef}
            judgeAssignmentsError={judgeAssignmentsError}
          />
          <CompetitionWorkspace context={workspaceContext} onNotice={onNotice} />
        </>
      )
    }
  }
}
