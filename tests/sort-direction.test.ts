import { expect, it } from "vitest"

import { parseSortDirection } from "../src/shared/sortDirection"

it.each([
  ["asc", "asc"],
  ["desc", "desc"],
] as const)("accepts %s sort direction", (value, expected) => {
  expect(parseSortDirection(value)).toBe(expected)
})

it.each(["", "ASC", "ascending", "invalid"])("rejects %j as a sort direction", (value) => {
  expect(parseSortDirection(value)).toBeUndefined()
})
