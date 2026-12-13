import { t } from "@/i18n/messages";
import { RefObject } from "react";

import { CompetitionTable } from "./CompetitionTable";
import type { CompetitionPageModel } from "./useCompetitionPage";

export const CompetitionPageContent = ({
  model,
  listRef,
}: {
  model: Extract<CompetitionPageModel, { status: "ready" }>
    listRef: RefObject<HTMLDivElement | null>
}) => {
  const list = (
    <div ref={listRef}>
      {model.competitions.length ? (
        <CompetitionTable competitions={model.competitions} />
      ) : (
        <p>{t("thereAreNoCompetitionsYet")}</p>
      )}
    </div>
  )

  switch (model.view.kind) {
    case "list":
    case "notFound":
      return (
        <>
          {model.view.kind === "notFound" && <p className="notice mb-3">{t("competitionNotFound")}</p>}
          {list}
        </>
      )
    case "detail":
      return (
        <>
          {model.ownEntriesLoading && <output>{t("loadingOwnEntries")}</output>}
          <div hidden>{list}</div>
        </>
      )
  }
}
