import { RefObject } from "react"
import { Link, useLocation, useNavigate } from "react-router"

import { t } from "@/i18n/messages"
import { formatDate } from "@/shared/formatDate"
import { QueryStatus } from "@/shared/QueryStatus"
import { useIsMobile } from "@/shared/useIsMobile"

import { competitionStatusLabel } from "./competitionStatus"
import { CompetitionTable, competitionLink } from "./CompetitionTable"
import type { CompetitionPageModel } from "./useCompetitionPage"

export const CompetitionPageContent = ({
  model,
  listRef,
  judgeAssignmentsError = false,
}: {
  model: Extract<CompetitionPageModel, { status: "ready" }>
  listRef: RefObject<HTMLDivElement | null>
  judgeAssignmentsError?: boolean
}) => {
  const isMobile = useIsMobile()
  const location = useLocation()
  const navigate = useNavigate()
  const showAll = location.hash === "#all-competitions"
  const roleView = new URLSearchParams(location.search).get("mobil")
  const profile = model.profile
  const competitionCount = model.totalItems ?? model.competitions.length
  const listParams = new URLSearchParams(location.search)
  const listIsFiltered = Boolean(listParams.get("sok")?.trim()) || listParams.get("arkiv") === "true"
  const showCompetitionTable = competitionCount > 0 || listIsFiltered || model.isError
  const isJudge = profile.roles.includes("MASTER") || profile.organizations.some((org) => org.roles.includes("JUDGE"))
  const isBrewer = profile.roles.includes("BREWER")
  const activeCompetitions = model.competitions.filter((competition) => competition.status !== "ARCHIVED")
  const brewerCompetitions = activeCompetitions.filter((competition) => competition.status === "REGISTRATION")
  const judgeCompetitions = activeCompetitions.filter((competition) => competition.status === "JUDGING")
  const mobileQueryStatus = (
    <QueryStatus
      isError={model.isError}
      isFetching={model.isFetching}
      retry={model.refetch}
      loadingMessage={t("loadingCompetitions")}
      className="mb-3"
    >
      {t("couldNotLoadCompetitions")}
    </QueryStatus>
  )
  const list = (
    <div ref={listRef}>
      <QueryStatus
        isError={model.isError}
        isFetching={model.isFetching}
        retry={model.refetch}
        loadingMessage={t("loadingCompetitions")}
      >
        {t("couldNotLoadCompetitions")}
      </QueryStatus>
      {showCompetitionTable ? (
        <CompetitionTable
          competitions={model.competitions}
          page={model.page}
          totalPages={model.totalPages}
          isFetching={model.isFetching}
          isError={model.isError}
        />
      ) : (
        <p>{t(listIsFiltered ? "noCompetitionsFound" : "thereAreNoCompetitionsYet")}</p>
      )}
    </div>
  )

  switch (model.view.kind) {
    case "list":
    case "notFound":
      return (
        <>
          {model.view.kind === "notFound" && <p className="notice mb-3">{t("competitionNotFound")}</p>}
          {isMobile && roleView === "dommer" ? (
            <div className="mobile__start-screen">
              <header className="mobile__welcome" id="mobile-top">
                <p className="mobile__eyebrow">{t("appTitle")}</p>
                <h2>{t("judge")}</h2>
              </header>
              {mobileQueryStatus}
              <section className="mobile__home-section">
                {judgeCompetitions.length ? (
                  <ul className="mobile__competition-list">
                    {judgeCompetitions.map((competition) => (
                      <li key={competition.id}>
                        <Link
                          className="mobile__card mobile__competition-card"
                          to={`${competitionLink(competition.id, new URLSearchParams())}&mobil=dommer`}
                        >
                          <span className="mobile__card-icon" aria-hidden="true">
                            ✦
                          </span>
                          <span className="mobile__card-main">
                            <strong>{competition.name}</strong>
                            <small>{competitionStatusLabel(competition.status)}</small>
                          </span>
                          <span aria-hidden="true">›</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : !model.isError && !judgeAssignmentsError ? (
                  <p className="mobile__empty">{t("youHaveNoAssignedEntriesInThisCompetition")}</p>
                ) : null}
              </section>
            </div>
          ) : isMobile && roleView === "brygger" ? (
            <div className="mobile__start-screen">
              <header className="mobile__welcome" id="mobile-top">
                <p className="mobile__eyebrow">{t("appTitle")}</p>
                <h2>{t("brewer")}</h2>
              </header>
              {mobileQueryStatus}
              <section className="mobile__home-section">
                {brewerCompetitions.length ? (
                  <ul className="mobile__competition-list">
                    {brewerCompetitions.map((competition) => (
                      <li key={competition.id}>
                        <Link
                          className="mobile__card mobile__competition-card"
                          to={`${competitionLink(competition.id, new URLSearchParams())}&mobil=brygger`}
                        >
                          <span className="mobile__card-icon" aria-hidden="true">
                            ◉
                          </span>
                          <span className="mobile__card-main">
                            <strong>{competition.name}</strong>
                            <small>{competitionStatusLabel(competition.status)}</small>
                          </span>
                          <span aria-hidden="true">›</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : !model.isError ? (
                  <p className="mobile__empty">{t("thereAreNoCompetitionsYet")}</p>
                ) : null}
              </section>
            </div>
          ) : isMobile ? (
            <div className="mobile__start-screen">
              <header className="mobile__welcome" id="mobile-top">
                <p className="mobile__eyebrow">{t("appTitle")}</p>
                <h2>{t("competitions")}</h2>
                <p>{isJudge && isBrewer ? t("welcomeIntro") : isJudge ? t("myJudgingAssignments") : t("myEntries")}</p>
              </header>
              {!showAll && mobileQueryStatus}
              {isJudge && (
                <section className="mobile__home-section">
                  <div className="mobile__section-heading">
                    <h3>{t("judge")}</h3>
                    <span>{judgeCompetitions.length}</span>
                  </div>
                  {judgeCompetitions.length ? (
                    <ul className="mobile__competition-list">
                      {judgeCompetitions.map((competition) => (
                        <li key={competition.id}>
                          <Link
                            className="mobile__card mobile__competition-card"
                            to={`${competitionLink(competition.id, new URLSearchParams())}&mobil=dommer`}
                          >
                            <span className="mobile__card-icon" aria-hidden="true">
                              ✦
                            </span>
                            <span className="mobile__card-main">
                              <strong>{competition.name}</strong>
                              <small>
                                {competitionStatusLabel(competition.status)}
                                {competition.eventDate ? ` · ${formatDate(competition.eventDate)}` : ""}
                              </small>
                            </span>
                            <span aria-hidden="true">›</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : !model.isError && !judgeAssignmentsError ? (
                    <p className="mobile__empty">{t("youHaveNoAssignedEntriesInThisCompetition")}</p>
                  ) : null}
                </section>
              )}
              {isBrewer && (
                <section className="mobile__home-section">
                  <div className="mobile__section-heading">
                    <h3>{t("myEntries")}</h3>
                    <span>{brewerCompetitions.length}</span>
                  </div>
                  {brewerCompetitions.length ? (
                    <ul className="mobile__competition-list">
                      {brewerCompetitions.map((competition) => (
                        <li key={competition.id}>
                          <Link
                            className="mobile__card mobile__competition-card"
                            to={`${competitionLink(competition.id, new URLSearchParams())}&mobil=brygger`}
                          >
                            <span className="mobile__card-icon" aria-hidden="true">
                              ◉
                            </span>
                            <span className="mobile__card-main">
                              <strong>{competition.name}</strong>
                              <small>
                                {competitionStatusLabel(competition.status)}
                                {competition.eventDate ? ` · ${formatDate(competition.eventDate)}` : ""}
                              </small>
                            </span>
                            <span aria-hidden="true">›</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : !model.isError ? (
                    <p className="mobile__empty">{t("thereAreNoCompetitionsYet")}</p>
                  ) : null}
                </section>
              )}
              {(competitionCount > 1 || listIsFiltered) && (
                <section className="mobile__home-section">
                  <div id="all-competitions" className="mobile__card mobile__all-competitions">
                    <button
                      type="button"
                      aria-expanded={showAll}
                      onClick={() =>
                        navigate(`${location.pathname}${location.search}${showAll ? "" : "#all-competitions"}`)
                      }
                    >
                      {t("allCompetitions")} <span aria-hidden="true">↓</span>
                    </button>
                    {showAll && <div className="mobile__all-competitions-content">{list}</div>}
                  </div>
                </section>
              )}
            </div>
          ) : (
            list
          )}
        </>
      )
    case "detail":
      return (
        <>
          <QueryStatus
            isError={model.ownEntriesError}
            isFetching={model.ownEntriesLoading}
            retry={model.retryOwnEntries}
            loadingMessage={t("loadingOwnEntries")}
          >
            {t("couldNotLoadTheEntries")}
          </QueryStatus>
          {!isMobile && <div hidden>{list}</div>}
        </>
      )
  }
}
