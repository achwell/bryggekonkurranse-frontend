import type { MouseEventHandler, ReactNode } from "react"

export const SortableHeader = ({
  sort,
  onSort,
  controls,
  children,
}: {
  sort: false | "asc" | "desc"
  onSort: MouseEventHandler<HTMLButtonElement> | undefined
  controls?: ReactNode
  children: ReactNode
}) => (
  <th scope="col" aria-sort={sort === "asc" ? "ascending" : sort === "desc" ? "descending" : undefined}>
    <div className="flex items-center">
      <button
        type="button"
        className="w-full whitespace-nowrap p-3 text-left hover:bg-surface-highlight"
        onClick={onSort}
      >
        {children}
        <span className="ml-1" aria-hidden="true">
          {sort === "asc" ? "↑" : sort === "desc" ? "↓" : "↕"}
        </span>
      </button>
      {controls}
    </div>
  </th>
)
