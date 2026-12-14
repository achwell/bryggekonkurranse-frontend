import { RefObject, useEffect, useState } from "react"
import { Link, useLocation } from "react-router"

import { t } from "@/i18n/messages"
import { formatDate } from "@/shared/formatDate"
import { useIsMobile } from "@/shared/useIsMobile"

import { competitionStatusLabel } from "./competitionStatus"
import { CompetitionTable, competitionLink } from "./CompetitionTable"
import type { CompetitionPageModel } from "./useCompetitionPage"

export const CompetitionPageContent = ({
  model,
  listRef,
}: {
  model: Extract<CompetitionPageModel, { status: "ready" }>
  listRef: RefObject<HTMLDivElement | null>
}) => {
  const [showAll, setShowAll] = useState(false)
  const isMobile = useIsMobile()
  const location = useLocation()
  const roleView = new URLSearchParams(location.search).get("mobil")
  useEffect(() => {
    if (location.hash === "#all-competitions") setShowAll(true)
  }, [location.hash])
  const profile = model.profile
  const isJudge = profile.roles.includes("MASTER") || profile.organizations.some((org) => org.roles.includes("JUDGE"))
  const isBrewer = profile.roles.includes("BREWER")
  const activeCompetitions = model.competitions.filter((competition) => competition.status !== "ARCHIVED")
  const brewerCompetitions = activeCompetitions.filter((competition) => competition.status === "REGISTRATION")
  const judgeCompetitions = activeCompetitions.filter((competition) => competition.status === "JUDGING")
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
          {isMobile && roleView === "dommer" ? (
            <div className="mobile-start-screen">
              <header className="mobile-welcome" id="mobile-top">
                <p className="mobile-eyebrow">{t("appTitle")}</p>
                <h2>{t("judge")}</h2>
              </header>
              <section className="mobile-home-section">
                {judgeCompetitions.length ? (
                  <ul className="mobile-competition-list">
                    {judgeCompetitions.map((competition) => (
                      <li key={competition.id}>
                        <Link
                          className="mobile-competition-card"
                          to={`${competitionLink(competition.id, new URLSearchParams())}&mobil=dommer`}
                        >
                          <span className="mobile-card-icon" aria-hidden="true">
                            ✦
                          </span>
                          <span className="mobile-card-main">
                            <strong>{competition.name}</strong>
                            <small>{competitionStatusLabel(competition.status)}</small>
                          </span>
                          <span aria-hidden="true">›</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mobile-empty">{t("youHaveNoAssignedEntriesInThisCompetition")}</p>
                )}
              </section>
            </div>
          ) : isMobile && roleView === "brygger" ? (
            <div className="mobile-start-screen">
              <header className="mobile-welcome" id="mobile-top">
                <p className="mobile-eyebrow">{t("appTitle")}</p>
                <h2>{t("brewer")}</h2>
              </header>
              <section className="mobile-home-section">
                {brewerCompetitions.length ? (
                  <ul className="mobile-competition-list">
                    {brewerCompetitions.map((competition) => (
                      <li key={competition.id}>
                        <Link
                          className="mobile-competition-card"
                          to={`${competitionLink(competition.id, new URLSearchParams())}&mobil=brygger`}
                        >
                          <span className="mobile-card-icon" aria-hidden="true">
                            ◉
                          </span>
                          <span className="mobile-card-main">
                            <strong>{competition.name}</strong>
                            <small>{competitionStatusLabel(competition.status)}</small>
                          </span>
                          <span aria-hidden="true">›</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mobile-empty">{t("thereAreNoCompetitionsYet")}</p>
                )}
              </section>
            </div>
          ) : isMobile ? (
            <div className="mobile-start-screen">
              <header className="mobile-welcome" id="mobile-top">
                <p className="mobile-eyebrow">{t("appTitle")}</p>
                <h2>{t("competitions")}</h2>
                <p>{isJudge && isBrewer ? t("welcomeIntro") : isJudge ? t("myJudgingAssignments") : t("myEntries")}</p>
              </header>
              {isJudge && (
                <section className="mobile-home-section">
                  <div className="mobile-section-heading">
                    <h3>{t("judge")}</h3>
                    <span>{judgeCompetitions.length}</span>
                  </div>
                  {judgeCompetitions.length ? (
                    <ul className="mobile-competition-list">
                      {judgeCompetitions.map((competition) => (
                        <li key={competition.id}>
                          <Link
                            className="mobile-competition-card"
                            to={`${competitionLink(competition.id, new URLSearchParams())}&mobil=dommer`}
                          >
                            <span className="mobile-card-icon" aria-hidden="true">
                              ✦
                            </span>
                            <span className="mobile-card-main">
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
                  ) : (
                    <p className="mobile-empty">{t("youHaveNoAssignedEntriesInThisCompetition")}</p>
                  )}
                </section>
              )}
              {isBrewer && (
                <section className="mobile-home-section">
                  <div className="mobile-section-heading">
                    <h3>{t("myEntries")}</h3>
                    <span>{brewerCompetitions.length}</span>
                  </div>
                  {brewerCompetitions.length ? (
                    <ul className="mobile-competition-list">
                      {brewerCompetitions.map((competition) => (
                        <li key={competition.id}>
                          <Link
                            className="mobile-competition-card"
                            to={`${competitionLink(competition.id, new URLSearchParams())}&mobil=brygger`}
                          >
                            <span className="mobile-card-icon" aria-hidden="true">
                              ◉
                            </span>
                            <span className="mobile-card-main">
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
                  ) : (
                    <p className="mobile-empty">{t("thereAreNoCompetitionsYet")}</p>
                  )}
                </section>
              )}
              {model.competitions.length > 1 && (
                <section className="mobile-home-section">
                  <details
                    id="all-competitions"
                    className="mobile-all-competitions"
                    open={showAll}
                  >
                    <summary
                      onClick={(event) => {
                        event.preventDefault()
                        setShowAll((current) => !current)
                      }}
                    >
                      {t("allCompetitions")} <span aria-hidden="true">↓</span>
                    </summary>
                    {showAll && <div className="mobile-all-competitions-content">{list}</div>}
                  </details>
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
          {model.ownEntriesLoading && <output>{t("loadingOwnEntries")}</output>}
          {!isMobile && <div hidden>{list}</div>}
        </>
      )
  }
}
