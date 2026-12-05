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
import { useEffect } from "react"
import { Link, useSearchParams } from "react-router"

import { paths } from "@/app/paths"
import { t } from "@/i18n/messages"
import { formatDate } from "@/shared/formatDate"
import { SortableHeader } from "@/shared/tables/SortableHeader"
import { TablePagination } from "@/shared/tables/TablePagination"
import { useListLocation } from "@/shared/tables/useListLocation"
import type { CompetitionDetails } from "@/types"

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
  const { params, sorting, pagination, update, onSortingChange, onPaginationChange } = useListLocation("name", [
    "name",
    "date",
    "styleVersions",
  ])
  const globalFilter = params.get("sok") ?? ""
  const table = useTable({
    features,
    data: competitions,
    columns,
    getRowId: (competition) => competition.id,
    globalFilterFn: filterFn_includesString,
    enableMultiSort: false,
    autoResetPageIndex: false,
    state: { sorting, pagination, globalFilter },
    onSortingChange,
    onPaginationChange,
  })
  const lastPageIndex = Math.max(0, table.getPageCount() - 1)
  useEffect(() => {
    if (pagination.pageIndex > lastPageIndex) {
      update({ side: lastPageIndex ? String(lastPageIndex + 1) : undefined }, true)
    }
  }, [lastPageIndex, pagination.pageIndex, update])
  const rows = table.getRowModel().rows

  return (
    <div className="grid grid-cols-1 gap-4">
      <label className="sm:max-w-sm">
        {t("searchCompetitions")}{" "}
        <input
          type="search"
          value={table.state.globalFilter ?? ""}
          onChange={(event) => update({ sok: event.target.value, side: undefined }, true)}
        />
      </label>
      <ul className="grid gap-3 sm:hidden" aria-label={t("competitions")}>
        {rows.map((row) => {
          const competition = row.original
          return (
            <li key={row.id} className="grid gap-2 rounded-xl border border-line-subtle bg-white p-4">
              <CompetitionRowLink competition={competition} />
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
      <div className="hidden overflow-x-auto rounded-xl border border-line-subtle sm:block">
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
      {table.getPageCount() > 1 && (
        <div className="flex justify-center sm:justify-end">
          <TablePagination table={table} />
        </div>
      )}
    </div>
  )
}
