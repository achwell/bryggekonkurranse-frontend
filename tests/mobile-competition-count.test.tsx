import { readFile } from "node:fs/promises"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router"
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest"

const state = vi.hoisted(() => ({
  profile: {
    id: "user-1",
    roles: ["BREWER"],
    organizations: [
      { id: "org-1", name: "Org one", roles: [] },
      { id: "org-2", name: "Org two", roles: [] },
    ],
  },
  competitionResult: {
    loading: true,
    items: [] as Array<{ id: string; name: string }>,
    totalItems: undefined as number | undefined,
  },
  organizationQueries: [] as string[],
}))

vi.mock("../src/features/auth/sessionApi", () => ({
  useProfileQuery: () => ({
    data: state.profile,
    isLoading: false,
    isFetching: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useLogoutMutation: () => ({ mutateAsync: vi.fn(), isPending: false, isError: false }),
}))

vi.mock("../src/features/competitions/competitionsApi", () => ({
  useCompetitionsPageQuery: (query: { organizationId?: string }) => {
    if (query.organizationId) state.organizationQueries.push(query.organizationId)
    return {
      data:
        state.competitionResult.totalItems === undefined
          ? undefined
          : {
              items: state.competitionResult.items,
              page: 0,
              totalPages: 1,
              totalItems: state.competitionResult.totalItems,
            },
      isLoading: state.competitionResult.loading,
      isError: false,
      refetch: vi.fn(),
    }
  },
  useCompetitionByIdQuery: () => ({ isLoading: false, isError: false, refetch: vi.fn() }),
  useJudgeAssignmentCompetitionIdsQuery: () => ({ data: [] }),
}))

vi.mock("../src/features/competitions/beerEntriesApi", () => ({
  useBeerEntriesQuery: () => ({ data: undefined, isLoading: false }),
}))

vi.mock("../src/features/competitions/CompetitionPageContainer", () => ({
  CompetitionPageContainer: () => <div>Competition list</div>,
}))

import { installMessages } from "../src/i18n/messages"

let Layout: typeof import("../src/app/Layout").Layout
let CompetitionsRoute: typeof import("../src/app/routes/CompetitionsRoute").Component

const OtherPage = () => <h1>Account page</h1>
const queryClient = new QueryClient()
const renderApp = () =>
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/konkurranser"]}>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/konkurranser" element={<CompetitionsRoute />} />
            <Route path="/min-konto" element={<OtherPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )

beforeEach(() => {
  queryClient.clear()
  state.competitionResult = { loading: true, items: [], totalItems: undefined }
  state.organizationQueries = []
  window.matchMedia = () => ({
    matches: true,
    media: "(max-width: 639px)",
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })
})

beforeAll(async () => {
  installMessages(
    "nb",
    JSON.parse(await readFile(`${process.cwd()}/../backend/src/main/resources/i18n/nb.json`, "utf8")),
  )
  ;({ Layout } = await import("../src/app/Layout"))
  ;({ Component: CompetitionsRoute } = await import("../src/app/routes/CompetitionsRoute"))
})

afterEach(cleanup)

test("mobile nav receives competition total and clears it after navigating away", async () => {
  const app = renderApp()
  expect(screen.queryByRole("link", { name: "Alle konkurranser" })).toBeNull()

  state.competitionResult = {
    loading: false,
    items: [{ id: "one", name: "One" }],
    totalItems: 3,
  }
  app.rerender(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/konkurranser"]}>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/konkurranser" element={<CompetitionsRoute />} />
            <Route path="/min-konto" element={<OtherPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  expect(await screen.findByRole("link", { name: "Alle konkurranser" })).toBeTruthy()

  await import("@testing-library/user-event").then(async ({ default: userEvent }) => {
    await userEvent.click(screen.getByRole("link", { name: "Min konto" }))
  })
  await screen.findByText("Account page")
  await waitFor(() => expect(screen.queryByRole("link", { name: "Alle konkurranser" })).toBeNull())
})

test("changing organization updates the competition query without reloading the layout", async () => {
  const app = renderApp()
  await waitFor(() => expect(state.organizationQueries).toContain("org-1"))
  expect(screen.getByRole("heading", { name: "Konkurranser" })).toBeTruthy()

  const { default: userEvent } = await import("@testing-library/user-event")
  await userEvent.selectOptions(screen.getByRole("combobox", { name: "Organisasjon" }), "org-2")

  await waitFor(() => expect(state.organizationQueries).toContain("org-2"))
  expect(screen.getByRole("heading", { name: "Konkurranser" })).toBeTruthy()
  expect((screen.getByRole("combobox", { name: "Organisasjon" }) as HTMLSelectElement).value).toBe("org-2")
  app.unmount()
})
