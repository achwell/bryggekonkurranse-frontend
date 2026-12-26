import { readFile } from "node:fs/promises"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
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
  disqualifyAssignedEntry: vi.fn(),
  organizerAction: vi.fn(),
  beerRefetch: vi.fn(),
  assignmentRefetch: vi.fn(),
  workspaceRefetch: vi.fn(),
  mutationRejected: vi.fn(),
  invalidateEntryChange: vi.fn(),
  invalidateJudgingChange: vi.fn(),
  ApiRequestError: class MockApiRequestError extends Error {
    status: number
    constructor(status: number) {
      super(`HTTP ${status}`)
      this.status = status
    }
  },
}))

vi.mock("@/features/competitions/beerEntriesApi", () => ({
  useBeerEntriesPageQuery: mocks.beerQuery,
}))
vi.mock("@/features/judging/judgingApi", () => ({
  useJudgeAssignmentsPageQuery: mocks.assignmentQuery,
  useJudgingWorkspaceQuery: mocks.workspaceQuery,
}))
vi.mock("@/api/client", () => ({
  ApiRequestError: mocks.ApiRequestError,
  createBeerEntry: mocks.createBeerEntry,
  deleteBeerEntry: vi.fn(),
  updateBeerEntry: vi.fn(),
  saveJudgeReview: mocks.saveJudgeReview,
  disqualifyAssignedEntry: mocks.disqualifyAssignedEntry,
}))
vi.mock("@/features/competitions/competitionChanges", () => ({
  invalidateEntryChange: mocks.invalidateEntryChange,
  invalidateJudgingChange: mocks.invalidateJudgingChange,
}))
vi.mock("@/features/competitions/BeerEntryEditor", () => ({
  BeerEntryEditor: ({ onSave }: { onSave: (body: unknown) => Promise<void> }) => (
    <button type="button" onClick={() => void onSave({}).catch(() => mocks.mutationRejected())}>
      Save entry
    </button>
  ),
}))
vi.mock("@/features/judging/JudgeReviewDialog", () => ({
  JudgeReviewDialog: ({ onSave }: { onSave: (review: unknown) => Promise<void> }) => (
    <button type="button" onClick={() => void onSave({}).catch(() => mocks.mutationRejected())}>
      Save review
    </button>
  ),
}))
vi.mock("@/features/judging/OrganizerJudgingEditor", () => ({
  OrganizerJudgingEditor: ({ save }: { save: (action: () => Promise<unknown>, message: string) => Promise<void> }) => (
    <button
      type="button"
      onClick={() =>
        void save(() => mocks.organizerAction(), "Flighten er opprettet.").catch(() => mocks.mutationRejected())
      }
    >
      Save plan
    </button>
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
  mocks.beerRefetch.mockResolvedValue(undefined)
  mocks.assignmentRefetch.mockResolvedValue(undefined)
  mocks.workspaceRefetch.mockResolvedValue(undefined)
  mocks.beerQuery.mockReturnValue({
    data: { items: [], totalItems: 0, totalPages: 0 },
    isError: false,
    isFetching: false,
    refetch: mocks.beerRefetch,
  })
  mocks.assignmentQuery.mockReturnValue({
    data: {
      items: [
        {
          id: "assignment-1",
          entryId: "entry-1",
          style: {},
          review: null,
          round: { name: "Kvalifisering", stage: "PRELIMINARY", siteName: "Sal 1", closed: false },
        },
      ],
      totalItems: 1,
      totalPages: 1,
    },
    isError: false,
    isFetching: false,
    refetch: mocks.assignmentRefetch,
  })
  mocks.workspaceQuery.mockReturnValue({
    data: {
      judges: [],
      sites: [],
      historicalSites: [],
      panels: [],
      entries: [],
      rounds: [],
      disqualificationAllowed: true,
    },
    isError: false,
    isFetching: false,
    refetch: mocks.workspaceRefetch,
  })
  mocks.createBeerEntry.mockResolvedValue({})
  mocks.saveJudgeReview.mockResolvedValue({})
  mocks.disqualifyAssignedEntry.mockResolvedValue({})
  mocks.organizerAction.mockResolvedValue({})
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
  renderWithClient(
    <JudgeAssignments competitionId="competition-1" competitionName="Konkurranse" refreshSession={async () => {}} />,
  )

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
  renderWithClient(
    <OrganizerJudging
      competitionId="competition-1"
      versions={[]}
      competition={competition}
      refreshSession={async () => {}}
    />,
  )

  fireEvent.click(screen.getByRole("button", { name: "Opprett dommerpanel" }))
  fireEvent.click(screen.getByRole("button", { name: "Save plan" }))

  await waitFor(() => expect(mocks.invalidateJudgingChange).toHaveBeenCalled())
  expect(screen.queryByText("Flighten er opprettet.")).toBeNull()
  refresh.resolve()
  expect(await screen.findByText("Flighten er opprettet.")).toBeTruthy()
})

const competitionForJudging = {
  ...competition,
  status: "PLANNING" as const,
  styleVersions: [],
}

const renderBeerEntries = () =>
  renderWithClient(<BeerEntries competition={competition} refreshSession={async () => {}} />)

const renderJudgeAssignments = () =>
  renderWithClient(
    <JudgeAssignments competitionId="competition-1" competitionName="Konkurranse" refreshSession={async () => {}} />,
  )

const renderOrganizerJudging = () =>
  renderWithClient(
    <OrganizerJudging
      competitionId="competition-1"
      versions={[]}
      competition={competitionForJudging}
      refreshSession={async () => {}}
    />,
  )

const deferredVoid = () => {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

for (const status of [404, 409, 422]) {
  test(`BeerEntries waits for the page refetch after HTTP ${status}`, async () => {
    const refetch = deferredVoid()
    mocks.beerRefetch.mockReturnValue(refetch.promise)
    mocks.createBeerEntry.mockRejectedValue(new mocks.ApiRequestError(status))
    renderBeerEntries()

    fireEvent.click(screen.getByRole("button", { name: "Meld på bidrag" }))
    fireEvent.click(screen.getByRole("button", { name: "Save entry" }))

    await waitFor(() => expect(mocks.beerRefetch).toHaveBeenCalledOnce())
    expect(mocks.mutationRejected).not.toHaveBeenCalled()
    refetch.resolve()
    await waitFor(() => expect(mocks.mutationRejected).toHaveBeenCalledOnce())
  })

  test(`JudgeAssignments waits for the page refetch after HTTP ${status}`, async () => {
    const refetch = deferredVoid()
    mocks.assignmentRefetch.mockReturnValue(refetch.promise)
    mocks.saveJudgeReview.mockRejectedValue(new mocks.ApiRequestError(status))
    renderJudgeAssignments()

    fireEvent.click(screen.getByRole("button", { name: "Bedøm bidrag" }))
    fireEvent.click(screen.getByRole("button", { name: "Save review" }))

    await waitFor(() => expect(mocks.assignmentRefetch).toHaveBeenCalledOnce())
    expect(mocks.mutationRejected).not.toHaveBeenCalled()
    refetch.resolve()
    await waitFor(() => expect(mocks.mutationRejected).toHaveBeenCalledOnce())
  })

  test(`JudgeAssignments waits for the page refetch after disqualification HTTP ${status}`, async () => {
    const refetch = deferredVoid()
    mocks.assignmentRefetch.mockReturnValue(refetch.promise)
    mocks.disqualifyAssignedEntry.mockRejectedValue(new mocks.ApiRequestError(status))
    renderJudgeAssignments()
    const user = userEvent.setup()

    await user.click(screen.getByRole("button", { name: "Diskvalifiser bidrag" }))
    const dialog = screen.getByRole("dialog", { name: "Diskvalifiser bidrag" })
    await user.type(within(dialog).getByRole("textbox", { name: "Begrunnelse for diskvalifisering" }), "Feil merking")
    await user.click(within(dialog).getByRole("button", { name: "Diskvalifiser bidrag" }))

    await waitFor(() => expect(mocks.assignmentRefetch).toHaveBeenCalledOnce())
    expect(within(dialog).queryByRole("alert")).toBeNull()
    refetch.resolve()
    expect(await within(dialog).findByRole("alert")).toBeTruthy()
  })

  test(`OrganizerJudging waits for the workspace refetch after HTTP ${status}`, async () => {
    const refetch = deferredVoid()
    mocks.workspaceRefetch.mockReturnValue(refetch.promise)
    mocks.organizerAction.mockRejectedValue(new mocks.ApiRequestError(status))
    renderOrganizerJudging()

    fireEvent.click(screen.getByRole("button", { name: "Opprett dommerpanel" }))
    fireEvent.click(screen.getByRole("button", { name: "Save plan" }))

    await waitFor(() => expect(mocks.workspaceRefetch).toHaveBeenCalledOnce())
    expect(mocks.mutationRejected).not.toHaveBeenCalled()
    refetch.resolve()
    await waitFor(() => expect(mocks.mutationRejected).toHaveBeenCalledOnce())
  })
}
