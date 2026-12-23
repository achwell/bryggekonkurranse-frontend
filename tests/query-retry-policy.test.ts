import { describe, expect, it } from "vitest"

import { ApiRequestError } from "../src/api/client"
import { shouldRetryQuery } from "../src/app/queryClient"

describe("shouldRetryQuery", () => {
  it("retries network failures up to two times", () => {
    const error = new TypeError("Network unavailable")
    expect(shouldRetryQuery(0, error)).toBe(true)
    expect(shouldRetryQuery(1, error)).toBe(true)
    expect(shouldRetryQuery(2, error)).toBe(false)
  })

  it("retries server errors but not client errors", () => {
    expect(shouldRetryQuery(0, new ApiRequestError(503, "Unavailable"))).toBe(true)
    expect(shouldRetryQuery(0, new ApiRequestError(500, "Server error"))).toBe(true)
    expect(shouldRetryQuery(0, new ApiRequestError(429, "Too many requests"))).toBe(false)
    expect(shouldRetryQuery(0, new ApiRequestError(401, "Unauthorized"))).toBe(false)
  })

  it("does not retry aborted requests", () => {
    expect(shouldRetryQuery(0, new DOMException("Aborted", "AbortError"))).toBe(false)
  })
})
