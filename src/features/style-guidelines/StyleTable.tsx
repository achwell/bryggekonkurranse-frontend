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
import clsx from "clsx"
import { useMemo } from "react"

import { t } from "@/i18n/messages"
import { formatStyleCode } from "@/shared/formatStyleCode"
import { inputBox, secondaryButton } from "@/shared/forms/EditDialog"
import type { StyleCategoryData, StyleRow } from "@/types"

import { formatRange } from "./styleFields"

export const styleKey = (number: number, code: string) => `${number}-${code}`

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

const columns: ColumnDef<typeof features, StyleRow>[] = [
  {
    id: "code",
    header: t("code"),
    accessorFn: (row) => formatStyleCode(row.categoryNumber, row.style.code),
    sortFn: "alphanumeric",
  },
  { id: "name", header: t("styleLabel"), accessorFn: (row) => row.style.name },
  { id: "category", header: t("category"), accessorKey: "categoryName" },
  {
    id: "abv",
    header: t("alcohol"),
    accessorFn: (row) => row.style.vitals?.abvMin ?? row.style.vitals?.abvMax ?? undefined,
    enableGlobalFilter: false,
    sortUndefined: "last",
    cell: ({ row }) => formatRange(row.original.style.vitals?.abvMin, row.original.style.vitals?.abvMax, "%"),
  },
  {
    id: "ibu",
    header: t("ibu"),
    accessorFn: (row) => row.style.vitals?.ibuMin ?? row.style.vitals?.ibuMax ?? undefined,
    enableGlobalFilter: false,
    sortUndefined: "last",
    cell: ({ row }) => formatRange(row.original.style.vitals?.ibuMin, row.original.style.vitals?.ibuMax),
  },
]

type StyleTableProps = {
  categories: StyleCategoryData[]
  category: string
  selected: string
  onCategory: (category: string) => void
  onSelect: (row: StyleRow) => void
}

export const StyleTable = ({ categories, category, selected, onCategory, onSelect }: StyleTableProps) => {
  const rows = useMemo(
    () =>
      categories
        .filter((item) => !category || String(item.number) === category)
        .flatMap((item) =>
          item.styles.map((style) => ({
            key: styleKey(item.number, style.code),
            categoryNumber: item.number,
            categoryName: item.name,
            style,
          })),
        ),
    [categories, category],
  )

  const table = useTable({
    features,
    columns,
    data: rows,
    getRowId: (row) => row.key,
    globalFilterFn: filterFn_includesString,
    enableMultiSort: false,
    initialState: { sorting: [{ id: "code", desc: false }] },
  })
  const matchCount = table.getFilteredRowModel().rows.length
  const pageRows = table.getRowModel().rows

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          {t("searchStyles")}{" "}
          <input
            type="search"
            placeholder={t("styleNameCodeOrCategory")}
            value={table.state.globalFilter ?? ""}
            onChange={(event) => table.setGlobalFilter(event.target.value)}
          />
        </label>
        <label>
          {t("category")}{" "}
          <select className={inputBox} value={category} onChange={(event) => onCategory(event.target.value)}>
            <option value="">{t("allCategories")}</option>
            {categories.map((item) => (
              <option value={item.number} key={item.number}>
                {item.number}. {item.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="overflow-x-auto rounded-xl border border-harbor-200">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{t("stylesInSelectedVersion")}</caption>
          <thead className="bg-harbor-50">
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => {
                  const sort = header.column.getIsSorted()
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={sort === "asc" ? "ascending" : sort === "desc" ? "descending" : undefined}
                    >
                      <button
                        type="button"
                        className="w-full whitespace-nowrap px-3 py-3 text-left hover:bg-harbor-100"
                        onClick={header.column.getToggleSortingHandler()}
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        <span className="ml-1" aria-hidden="true">
                          {sort === "asc" ? "↑" : sort === "desc" ? "↓" : "↕"}
                        </span>
                      </button>
                    </th>
                  )
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-harbor-100">
            {pageRows.map((row) => (
              <tr key={row.id} className={clsx({ "bg-harbor-50": selected === row.id })}>
                {row.getAllCells().map((cell) => (
                  <td
                    key={cell.id}
                    className={clsx("px-3 py-3", {
                      "min-w-28": cell.column.id === "name" || cell.column.id === "category",
                      "whitespace-nowrap": cell.column.id !== "name" && cell.column.id !== "category",
                    })}
                  >
                    {cell.column.id === "name" ? (
                      <button
                        type="button"
                        id={`style-row-${row.id}`}
                        aria-controls={selected === row.id ? "style-details" : undefined}
                        aria-expanded={selected === row.id}
                        className="text-left font-semibold text-harbor-700 underline underline-offset-2"
                        onClick={() => onSelect(row.original)}
                      >
                        {row.original.style.name}
                      </button>
                    ) : (
                      flexRender(cell.column.columnDef.cell, cell.getContext())
                    )}
                  </td>
                ))}
              </tr>
            ))}
            {pageRows.length === 0 && (
              <tr>
                <td colSpan={columns.length} className="px-3 py-4">
                  {t("noStylesFound")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <output>{t(matchCount === 1 ? "singleStyleCount" : "styleCount", { count: matchCount })}</output>
        {matchCount > 0 && (
          <div className="flex items-center gap-3">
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
    </div>
  )
}
