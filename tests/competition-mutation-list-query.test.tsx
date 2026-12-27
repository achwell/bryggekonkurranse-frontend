import { readFile } from "node:fs/promises"

import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter, Outlet, Route, Routes } from "react-router"
import { afterEach, expect, test, vi } from "vitest"

import { competitionListKeys, competitionPageKeys } from "../src/features/competitions/competitionsApi"
import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"
import type { CompetitionDetails } from "../src/types"

const catalog = JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown
installMessages("nb", catalog)
setLanguage("nb")
const { useCompetitionMutations } = await import("../src/features/competitions/useCompetitionMutations")

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test("competition mutations do not subscribe to the unpaginated competition list", () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const SessionOutlet = () => (
    <Outlet context={{ profile: { organizations: [] }, refreshSession: async () => {}, setCompetitionCount: () => {} }} />
  )
  const MutationProbe = () => {
    useCompetitionMutations(async () => {}, () => {})
    return null
  }

  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route element={<SessionOutlet />}>
            <Route path="/" element={<MutationProbe />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )

  expect(queryClient.getQueryCache().findAll({ queryKey: competitionListKeys.all })).toHaveLength(0)
})

test("competition mutations wait for the list refresh after a 404", async () => {
  let finishRefresh!: (value: string[]) => void
  const refresh = new Promise<string[]>((resolve) => {
    finishRefresh = resolve
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const pageKey = competitionPageKeys.page({ page: 0, archived: false, search: "", sort: "name", direction: "asc" })
  const mutationRejected = vi.fn()
  const refreshQuery = vi.fn(() => refresh)
  const competition = { id: "competition-1" } as CompetitionDetails

  vi.stubGlobal(
    "fetch",
    async () => Response.json({ message: "Competition not found" }, { status: 404 }),
  )

  const Probe = () => {
    const mutations = useCompetitionMutations(async () => {}, () => {})
    useQuery({ queryKey: pageKey, queryFn: refreshQuery, initialData: [], staleTime: Infinity })
    return (
      <button type="button" onClick={() => void mutations.remove(competition).catch(mutationRejected)}>
        Delete missing competition
      </button>
    )
  }

  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <Probe />
      </MemoryRouter>
    </QueryClientProvider>,
  )

  fireEvent.click(screen.getByRole("button", { name: "Delete missing competition" }))
  await waitFor(() => expect(refreshQuery).toHaveBeenCalledOnce())
  expect(mutationRejected).not.toHaveBeenCalled()

  finishRefresh([])
  await waitFor(() => expect(mutationRejected).toHaveBeenCalledOnce())
})
