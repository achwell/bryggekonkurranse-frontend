import { readFile } from "node:fs/promises"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render } from "@testing-library/react"
import { MemoryRouter, Outlet, Route, Routes } from "react-router"
import { afterEach, expect, test } from "vitest"

import { competitionListKeys } from "../src/features/competitions/competitionsApi"
import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"

const catalog = JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown
installMessages("nb", catalog)
setLanguage("nb")
const { useCompetitionMutations } = await import("../src/features/competitions/useCompetitionMutations")

afterEach(cleanup)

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
