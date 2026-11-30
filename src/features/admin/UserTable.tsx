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
import { useEffect, useId, useState } from "react"

import { zRole } from "@/api/generated/zod.gen"
import { t } from "@/i18n/messages"
import { SelectionButtons } from "@/shared/forms/SelectionButtons"
import { SortableHeader } from "@/shared/tables/SortableHeader"
import { TablePagination } from "@/shared/tables/TablePagination"
import type { AdminUser, Role } from "@/types"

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
    filterFn: (row, _columnId, selectedRoles: Role[]) =>
      row.original.roles.some((role) => selectedRoles.includes(role)),
  },
]

const roleOptions = zRole.options

const RoleFilter = ({ selected, onChange }: { selected: Role[]; onChange: (roles: Role[]) => void }) => (
  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
    {roleOptions.map((role) => (
      <label key={role}>
        <input
          type="checkbox"
          checked={selected.includes(role)}
          onChange={(event) =>
            onChange(event.target.checked ? [...selected, role] : selected.filter((value) => value !== role))
          }
        />
        {roleLabels[role]}
      </label>
    ))}
    <SelectionButtons selectAll={() => onChange(roleOptions)} clearAll={() => onChange([])} />
  </div>
)

type UserTableProps = {
  users: AdminUser[]
  currentUserId: string
  onEdit: (user: AdminUser) => void
  onDelete: (user: AdminUser) => void
}

export const UserTable = ({ users, currentUserId, onEdit, onDelete }: UserTableProps) => {
  const [filterOpen, setFilterOpen] = useState(false)
  const filterId = useId()
  const table = useTable({
    features,
    data: users,
    columns,
    getRowId: (user) => user.id,
    globalFilterFn: filterFn_includesString,
    enableMultiSort: false,
    autoResetPageIndex: false,
    initialState: { sorting: [{ id: "displayName", desc: false }] },
  })
  const roleColumn = table.getColumn("roles")
  const selectedRoles = (roleColumn?.getFilterValue() as Role[] | undefined) ?? roleOptions
  const pageIndex = table.state.pagination.pageIndex
  const lastPageIndex = Math.max(0, table.getPageCount() - 1)
  useEffect(() => {
    if (pageIndex > lastPageIndex) table.setPageIndex(lastPageIndex)
  }, [lastPageIndex, pageIndex, table])
  const rows = table.getRowModel().rows
  const matchCount = table.getFilteredRowModel().rows.length

  return (
    <div className="grid gap-4">
      <label className="sm:max-w-sm">
        {t("searchUsers")}{" "}
        <input
          type="search"
          value={table.state.globalFilter ?? ""}
          onChange={(event) => {
            table.setGlobalFilter(event.target.value)
            table.setPageIndex(0)
          }}
        />
      </label>
      <div className="overflow-x-auto rounded-xl border border-line-subtle">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{t("registeredUsers")}</caption>
          <thead className="bg-surface-subtle">
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => (
                  <SortableHeader
                    key={header.id}
                    sort={header.column.getIsSorted()}
                    onSort={(event) => {
                      header.column.getToggleSortingHandler()?.(event)
                      table.setPageIndex(0)
                    }}
                    controls={
                      header.column.id === "roles" && (
                        <button
                          type="button"
                          className="mr-3 shrink-0 whitespace-nowrap text-accent-strong underline underline-offset-2"
                          aria-expanded={filterOpen}
                          aria-controls={filterOpen ? filterId : undefined}
                          onClick={() => setFilterOpen(!filterOpen)}
                        >
                          {t("filterByRole")}
                          {selectedRoles.length !== roleOptions.length &&
                            ` (${selectedRoles.length}/${roleOptions.length})`}
                        </button>
                      )
                    }
                  >
                    {flexRender(header.column.columnDef.header, header.getContext())}
                  </SortableHeader>
                ))}
                <th scope="col" className="px-3">
                  {t("actions")}
                </th>
              </tr>
            ))}
          </thead>
          {filterOpen && (
            <tbody id={filterId} className="border-b border-line-subtle bg-surface-subtle">
              <tr>
                <td colSpan={columns.length + 1} className="p-3">
                  <RoleFilter
                    selected={selectedRoles}
                    onChange={(roles) => {
                      roleColumn?.setFilterValue(roles.length === roleOptions.length ? undefined : roles)
                      table.setPageIndex(0)
                    }}
                  />
                </td>
              </tr>
            </tbody>
          )}
          <tbody className="divide-y divide-surface-highlight">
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
        {matchCount > 0 && <TablePagination table={table} />}
      </div>
    </div>
  )
}
