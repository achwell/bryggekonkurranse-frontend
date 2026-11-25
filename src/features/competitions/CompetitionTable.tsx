import {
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
  type ColumnDef,
} from "@tanstack/react-table"
import { Link } from "react-router"

import type { CompetitionDetails } from "@/api/generated"
import { paths } from "@/app/paths"
import { t } from "@/i18n/messages"
import { formatDate } from "@/shared/formatDate"
import { secondaryButton } from "@/shared/forms/EditDialog"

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

export const competitionLink = (id: string) => `${paths.competitions}?konkurranse=${id}`

const columns: ColumnDef<typeof features, CompetitionDetails>[] = [
  {
    accessorKey: "name",
    header: t("competition"),
    cell: ({ row }) => (
      <Link
        className="font-semibold text-harbor-700 underline underline-offset-2"
        to={competitionLink(row.original.id)}
        preventScrollReset
      >
        {row.original.name}
      </Link>
    ),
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
  const table = useTable({
    features,
    data: competitions,
    columns,
    getRowId: (competition) => competition.id,
    globalFilterFn: filterFn_includesString,
    enableMultiSort: false,
    initialState: { sorting: [{ id: "name", desc: false }] },
  })
  const rows = table.getRowModel().rows

  return (
    <div className="grid gap-4">
      <label className="sm:max-w-sm">
        {t("searchCompetitions")}{" "}
        <input
          type="search"
          value={table.state.globalFilter ?? ""}
          onChange={(event) => table.setGlobalFilter(event.target.value)}
        />
      </label>
      <div className="overflow-x-auto rounded-xl border border-harbor-200">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{t("competitions")}</caption>
          <thead className="bg-harbor-50">
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => {
                  const sorting = header.column.getIsSorted()
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={sorting === "asc" ? "ascending" : sorting === "desc" ? "descending" : undefined}
                    >
                      <button
                        type="button"
                        className="w-full whitespace-nowrap p-3 text-left hover:bg-harbor-100"
                        onClick={header.column.getToggleSortingHandler()}
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        <span className="ml-1" aria-hidden="true">
                          {sorting === "asc" ? "↑" : sorting === "desc" ? "↓" : "↕"}
                        </span>
                      </button>
                    </th>
                  )
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-harbor-100">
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
        <div className="flex items-center justify-end gap-3 text-sm">
          <button
            type="button"
            className={secondaryButton}
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.previousPage()}
          >
            {t("previous")}
          </button>
          <span>{t("pageOf", { page: table.state.pagination.pageIndex + 1, total: table.getPageCount() })}</span>
          <button
            type="button"
            className={secondaryButton}
            disabled={!table.getCanNextPage()}
            onClick={() => table.nextPage()}
          >
            {t("next")}
          </button>
        </div>
      )}
    </div>
  )
}
