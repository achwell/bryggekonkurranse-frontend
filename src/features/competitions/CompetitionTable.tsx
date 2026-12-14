import {
  type ColumnDef,
  columnFilteringFeature,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_includesString,
  flexRender,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_text,
  tableFeatures,
  useTable,
} from "@tanstack/react-table"
import { useState } from "react"
import { Link, useSearchParams } from "react-router"

import { paths } from "@/app/paths"
import { t } from "@/i18n/messages"
import { formatDate } from "@/shared/formatDate"
import { SortableHeader } from "@/shared/tables/SortableHeader"
import { TablePagination } from "@/shared/tables/TablePagination"
import { useListLocation, useListLocationPageLimit } from "@/shared/tables/useListLocation"
import { useIsMobile } from "@/shared/useIsMobile"
import type { CompetitionDetails } from "@/types"

import { competitionStatusLabel } from "./competitionStatus"

const features = tableFeatures({
  columnFilteringFeature,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSortingFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, text: sortFn_text },
})

export const competitionLink = (id: string | null, search: URLSearchParams) => {
  const params = new URLSearchParams(search)
  if (id) {
    params.set("konkurranse", id)
  } else {
    params.delete("konkurranse")
  }
  const query = params.toString()
  return query ? `${paths.competitions}?${query}` : paths.competitions
}

const CompetitionRowLink = ({ competition }: { competition: CompetitionDetails }) => {
  const [search] = useSearchParams()
  return (
    <Link
      className="font-semibold text-accent underline underline-offset-2"
      data-competition-id={competition.id}
      to={competitionLink(competition.id, search)}
      preventScrollReset
    >
      {competition.name}
    </Link>
  )
}

const columns: ColumnDef<typeof features, CompetitionDetails>[] = [
  {
    accessorKey: "name",
    header: t("competition"),
    cell: ({ row }) => <CompetitionRowLink competition={row.original} />,
  },
  {
    accessorKey: "status",
    header: t("competitionStatus"),
    cell: ({ row }) => competitionStatusLabel(row.original.status),
  },
  {
    id: "date",
    accessorFn: (competition) => competition.eventDate ?? undefined,
    header: t("date"),
    sortUndefined: "last",
    enableGlobalFilter: false,
    cell: ({ row }) => (row.original.eventDate ? formatDate(row.original.eventDate) : "–"),
  },
  {
    id: "styleVersions",
    accessorFn: (competition) =>
      competition.styleVersions
        .map(({ guidelineName, versionLabel }) => `${guidelineName} · ${versionLabel}`)
        .join(", "),
    header: t("styleGuidelines"),
    cell: (cell) => cell.getValue<string>() || "–",
  },
]

export const CompetitionTable = ({ competitions }: { competitions: CompetitionDetails[] }) => {
  const isMobile = useIsMobile()
  const { params, sorting, pagination, update, onSortingChange, onPaginationChange } = useListLocation("name", [
    "name",
    "status",
    "date",
    "styleVersions",
  ])
  const [archivedView, setArchivedView] = useState(false)
  const hasArchivedCompetitions = competitions.some(({ status }) => status === "ARCHIVED")
  const visibleCompetitions = competitions.filter(({ status }) => (status === "ARCHIVED") === archivedView)
  const globalFilter = params.get("sok") ?? ""
  const table = useTable({
    features,
    data: visibleCompetitions,
    columns,
    getRowId: (competition) => competition.id,
    globalFilterFn: filterFn_includesString,
    enableMultiSort: false,
    autoResetPageIndex: false,
    state: { sorting, pagination, globalFilter },
    onSortingChange,
    onPaginationChange,
  })
  useListLocationPageLimit(pagination.pageIndex, table.getPageCount(), update)
  const rows = table.getRowModel().rows

  return (
    <div className="grid grid-cols-1 gap-4">
      {hasArchivedCompetitions && (
        <div role="tablist" aria-label={t("competitions")} className="flex gap-2 border-b border-line-subtle">
          {[
            { archived: false, label: t("activeCompetitions") },
            { archived: true, label: t("archivedCompetitions") },
          ].map(({ archived, label }) => (
            <button
              key={label}
              type="button"
              role="tab"
              id={`competition-list-tab-${archived ? "archived" : "active"}`}
              aria-selected={archivedView === archived}
              aria-controls="competition-list-panel"
              className="min-h-11 whitespace-nowrap px-3 font-semibold aria-selected:border-b-2 aria-selected:border-malt-400"
              onClick={() => {
                setArchivedView(archived)
                update({ side: undefined }, true)
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div
        id="competition-list-panel"
        role="tabpanel"
        aria-labelledby={`competition-list-tab-${archivedView ? "archived" : "active"}`}
        className="grid grid-cols-1 gap-4"
      >
        <label className="sm:max-w-sm">
          {t("searchCompetitions")}{" "}
          <input
            type="search"
            value={table.state.globalFilter ?? ""}
            onChange={(event) => update({ sok: event.target.value, side: undefined }, true)}
          />
        </label>
        {isMobile ? (
          <ul className="grid gap-3" aria-label={t("competitions")}>
            {rows.map((row) => {
              const competition = row.original
              return (
                <li key={row.id} className="grid gap-2 rounded-xl border border-line-subtle bg-white p-4">
                  <CompetitionRowLink competition={competition} />
                  <p className="text-sm">
                    {t("competitionStatus")}: {competitionStatusLabel(competition.status)}
                  </p>
                  <p className="text-sm">
                    {t("date")}: {competition.eventDate ? formatDate(competition.eventDate) : "–"}
                  </p>
                  <p className="text-sm">
                    {t("styleGuidelines")}:{" "}
                    {competition.styleVersions
                      .map(({ guidelineName, versionLabel }) => `${guidelineName} · ${versionLabel}`)
                      .join(", ") || "–"}
                  </p>
                </li>
              )
            })}
            {rows.length === 0 && <li>{t("noCompetitionsFound")}</li>}
          </ul>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line-subtle">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">{t("competitions")}</caption>
              <thead className="bg-surface-subtle">
                {table.getHeaderGroups().map((group) => (
                  <tr key={group.id}>
                    {group.headers.map((header) => (
                      <SortableHeader
                        key={header.id}
                        sort={header.column.getIsSorted()}
                        onSort={header.column.getToggleSortingHandler()}
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                      </SortableHeader>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-surface-highlight">
                {rows.map((row) => (
                  <tr key={row.id}>
                    {row.getAllCells().map((cell) => (
                      <td key={cell.id} className="min-w-28 p-3 align-top">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={columns.length} className="p-3">
                      {t("noCompetitionsFound")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        {table.getPageCount() > 1 && (
          <div className="flex justify-center sm:justify-end">
            <TablePagination table={table} />
          </div>
        )}
      </div>
    </div>
  )
}
