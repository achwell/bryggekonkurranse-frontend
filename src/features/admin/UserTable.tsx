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

import type { AdminUser } from "@/api/generated"
import { t } from "@/i18n/messages"

import { roleLabels } from "./roleLabels"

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

const columns: ColumnDef<typeof features, AdminUser>[] = [
  { accessorKey: "displayName", header: t("name") },
  { id: "email", accessorFn: (user) => user.profile.email ?? "", header: t("email") },
  {
    id: "roles",
    accessorFn: (user) => user.roles.map((role) => roleLabels[role]).join(", "),
    header: t("rolesLabel"),
  },
]

type UserTableProps = {
  users: AdminUser[]
  currentUserId: string
  onEdit: (user: AdminUser) => void
  onDelete: (user: AdminUser) => void
}

export const UserTable = ({ users, currentUserId, onEdit, onDelete }: UserTableProps) => {
  const table = useTable({
    features,
    data: users,
    columns,
    getRowId: (user) => user.id,
    globalFilterFn: filterFn_includesString,
    enableMultiSort: false,
    initialState: { sorting: [{ id: "displayName", desc: false }] },
  })
  const rows = table.getRowModel().rows
  const matchCount = table.getFilteredRowModel().rows.length
  const page = table.state.pagination.pageIndex + 1

  return (
    <div className="grid gap-4">
      <label className="sm:max-w-sm">
        {t("searchUsers")}{" "}
        <input
          type="search"
          value={table.state.globalFilter ?? ""}
          onChange={(event) => table.setGlobalFilter(event.target.value)}
        />
      </label>
      <div className="overflow-x-auto rounded-xl border border-harbor-200">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{t("registeredUsers")}</caption>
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
                        onClick={header.column.getToggleSortingHandler()}
                        className="w-full px-3 py-3 text-left"
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        <span aria-hidden="true" className="ml-1">
                          {sort === "asc" ? "↑" : sort === "desc" ? "↓" : "↕"}
                        </span>
                      </button>
                    </th>
                  )
                })}
                <th scope="col" className="px-3">
                  {t("actions")}
                </th>
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-harbor-100">
            {rows.map((row) => (
              <tr key={row.id}>
                {row.getAllCells().map((cell) => (
                  <td key={cell.id} className="px-3 py-3">
                    {flexRender(cell.column.columnDef.cell, cell.getContext()) || "–"}
                  </td>
                ))}
                <td className="px-3 py-3">
                  <div className="flex gap-3">
                    <button
                      type="button"
                      className="underline"
                      aria-label={t("editNamedUser", {
                        name: row.original.profile.email ?? row.original.displayName,
                      })}
                      onClick={() => onEdit(row.original)}
                    >
                      {t("edit")}
                    </button>
                    {row.original.id !== currentUserId && (
                      <button
                        type="button"
                        className="error underline"
                        aria-label={t("deleteNamedUser", {
                          name: row.original.profile.email ?? row.original.displayName,
                        })}
                        onClick={() => onDelete(row.original)}
                      >
                        {t("deleteAction")}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={columns.length + 1} className="px-3 py-4">
                  {t("noUsersFound")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <span>{t(matchCount === 1 ? "singleUserCount" : "userCount", { count: matchCount })}</span>
        {matchCount > 0 && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="rounded-lg border border-harbor-300 px-3 py-2"
              disabled={!table.getCanPreviousPage()}
              onClick={() => table.previousPage()}
            >
              {t("previous")}
            </button>
            <span>{t("pageOf", { page, total: table.getPageCount() })}</span>
            <button
              type="button"
              className="rounded-lg border border-harbor-300 px-3 py-2"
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
