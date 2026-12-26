import { readFile } from "node:fs/promises"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { setLanguage } from "../src/i18n/language"
import { installMessages } from "../src/i18n/messages"
import type { CompetitionDetails } from "../src/types"

const mocks = vi.hoisted(() => ({
  beerQuery: vi.fn(),
  assignmentQuery: vi.fn(),
  workspaceQuery: vi.fn(),
  createBeerEntry: vi.fn(),
  saveJudgeReview: vi.fn(),
  invalidateEntryChange: vi.fn(),
  invalidateJudgingChange: vi.fn(),
}))

vi.mock("@/features/competitions/beerEntriesApi", () => ({
  useBeerEntriesPageQuery: mocks.beerQuery,
}))
vi.mock("@/features/judging/judgingApi", () => ({
  useJudgeAssignmentsPageQuery: mocks.assignmentQuery,
  useJudgingWorkspaceQuery: mocks.workspaceQuery,
}))
vi.mock("@/api/client", () => ({
  ApiRequestError: class ApiRequestError extends Error {},
  createBeerEntry: mocks.createBeerEntry,
  deleteBeerEntry: vi.fn(),
  updateBeerEntry: vi.fn(),
  saveJudgeReview: mocks.saveJudgeReview,
  disqualifyAssignedEntry: vi.fn(),
}))
vi.mock("@/features/competitions/competitionChanges", () => ({
  invalidateEntryChange: mocks.invalidateEntryChange,
  invalidateJudgingChange: mocks.invalidateJudgingChange,
}))
vi.mock("@/features/competitions/BeerEntryEditor", () => ({
  BeerEntryEditor: ({ onSave }: { onSave: (body: unknown) => Promise<void> }) => (
    <button type="button" onClick={() => void onSave({})}>Save entry</button>
  ),
}))
vi.mock("@/features/judging/JudgeReviewDialog", () => ({
  JudgeReviewDialog: ({ onSave }: { onSave: (review: unknown) => Promise<void> }) => (
    <button type="button" onClick={() => void onSave({})}>Save review</button>
  ),
}))
vi.mock("@/features/judging/OrganizerJudgingEditor", () => ({
  OrganizerJudgingEditor: ({ save }: { save: (action: () => Promise<unknown>, message: string) => Promise<void> }) => (
    <button type="button" onClick={() => void save(async () => {}, "Flighten er opprettet.")}>Save plan</button>
  ),
}))
vi.mock("@/features/competitions/EntrySubmittedDetails", () => ({
  EntryMeasurementsDetails: () => null,
  EntryStyleFieldsDetails: () => null,
}))
vi.mock("@/features/judging/JudgingDetails", () => ({
  JudgingStyle: () => null,
  ReviewSummary: () => null,
  sampleCode: () => "A1",
  siteLabel: () => "Bedømmingssted",
}))

installMessages("nb", JSON.parse(await readFile("../backend/src/main/resources/i18n/nb.json", "utf8")) as unknown)
setLanguage("nb")
const [{ BeerEntries }, { JudgeAssignments }, { OrganizerJudging }] = await Promise.all([
  import("../src/features/competitions/BeerEntries"),
  import("../src/features/judging/JudgeAssignments"),
  import("../src/features/judging/OrganizerJudging"),
])

const deferred = <T,>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

const competition = {
  id: "competition-1",
  name: "Konkurranse",
  openToAllBrewers: true,
  status: "REGISTRATION" as const,
  styleVersions: [{ id: "version-1" }],
  coOrganizerIds: [],
  judgingStages: [],
  preliminaryAdvances: 1,
  categoryFinalAdvances: 1,
  shareCategoryReviews: false,
  showJudgeNames: false,
  hasEntries: true,
  hasJudgingBeenDone: false,
  readyForJudging: false,
} as unknown as CompetitionDetails

const renderWithClient = (element: ReactNode) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={queryClient}>{element}</QueryClientProvider>)
}

beforeEach(() => {
  mocks.beerQuery.mockReturnValue({ data: { items: [], totalItems: 0, totalPages: 0 }, isError: false, isFetching: false, refetch: vi.fn() })
  mocks.assignmentQuery.mockReturnValue({ data: { items: [{ id: "assignment-1", entryId: "entry-1", style: {}, review: null }], totalItems: 1, totalPages: 1 }, isError: false, isFetching: false, refetch: vi.fn() })
  mocks.workspaceQuery.mockReturnValue({ data: { judges: [], sites: [], historicalSites: [], panels: [], entries: [], rounds: [], disqualificationAllowed: true }, isError: false, isFetching: false, refetch: vi.fn() })
  mocks.createBeerEntry.mockResolvedValue({})
  mocks.saveJudgeReview.mockResolvedValue({})
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

test("BeerEntries waits for the entry list refresh before showing its success notice", async () => {
  const refresh = deferred<void>()
  mocks.invalidateEntryChange.mockReturnValue(refresh.promise)
  renderWithClient(<BeerEntries competition={competition} refreshSession={async () => {}} />)

  fireEvent.click(screen.getByRole("button", { name: "Meld på bidrag" }))
  fireEvent.click(screen.getByRole("button", { name: "Save entry" }))

  expect(await screen.findByRole("button", { name: "Save entry" })).toBeTruthy()
  expect(screen.queryByText("Bidraget er meldt på.")).toBeNull()
  refresh.resolve()
  expect(await screen.findByText("Bidraget er meldt på.")).toBeTruthy()
})

test("JudgeAssignments waits for the assignment refresh before showing its success notice", async () => {
  const refresh = deferred<void>()
  mocks.invalidateJudgingChange.mockReturnValue(refresh.promise)
  renderWithClient(<JudgeAssignments competitionId="competition-1" competitionName="Konkurranse" refreshSession={async () => {}} />)

  fireEvent.click(screen.getByRole("button", { name: "Bedøm bidrag" }))
  fireEvent.click(screen.getByRole("button", { name: "Save review" }))

  await waitFor(() => expect(mocks.invalidateJudgingChange).toHaveBeenCalled())
  expect(screen.queryByText("Bedømmingen er lagret.")).toBeNull()
  refresh.resolve()
  expect(await screen.findByText("Bedømmingen er lagret.")).toBeTruthy()
})

test("OrganizerJudging waits for the judging plan refresh before showing its success notice", async () => {
  const refresh = deferred<void>()
  mocks.invalidateJudgingChange.mockReturnValue(refresh.promise)
  renderWithClient(<OrganizerJudging competitionId="competition-1" versions={[]} competition={competition} refreshSession={async () => {}} />)

  fireEvent.click(screen.getByRole("button", { name: "Opprett dommerpanel" }))
  fireEvent.click(screen.getByRole("button", { name: "Save plan" }))

  await waitFor(() => expect(mocks.invalidateJudgingChange).toHaveBeenCalled())
  expect(screen.queryByText("Flighten er opprettet.")).toBeNull()
  refresh.resolve()
  expect(await screen.findByText("Flighten er opprettet.")).toBeTruthy()
})
