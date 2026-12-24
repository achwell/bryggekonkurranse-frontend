export type SortDirection = "asc" | "desc"

export const parseSortDirection = (value: string): SortDirection | undefined => {
  if (value === "asc" || value === "desc") return value
  return undefined
}
