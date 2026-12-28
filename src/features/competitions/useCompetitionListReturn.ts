import { useEffect, useRef } from "react"
import { useNavigate, useSearchParams } from "react-router"

import { competitionLink } from "./CompetitionTable"

export const useCompetitionListReturn = (selectedId: string | null, isFetching = false) => {
  const [search] = useSearchParams()
  const navigate = useNavigate()
  const listRef = useRef<HTMLDivElement>(null)
  const returnFocusId = useRef<string | null>(null)

  useEffect(() => {
    if (selectedId || isFetching || !returnFocusId.current) return

    const links = listRef.current?.querySelectorAll<HTMLAnchorElement>("a[data-competition-id]")
    const target =
      Array.from(links ?? []).find((link) => link.dataset.competitionId === returnFocusId.current) ??
      listRef.current?.querySelector<HTMLInputElement>('input[type="search"]')
    target?.focus()
    returnFocusId.current = null
  }, [selectedId, isFetching])

  const returnToList = (competitionId: string) => {
    returnFocusId.current = competitionId
    void navigate(competitionLink(null, search), { preventScrollReset: true })
  }

  return { listRef, returnToList }
}
