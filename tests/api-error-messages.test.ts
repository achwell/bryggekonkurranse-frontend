import { describe, expect, it } from "vitest"

import { ApiRequestError } from "../src/api/client"
import { apiErrorMessage } from "../src/api/errorMessages"

const options = {
  fallback: "Could not save. Try again.",
  session: "You no longer have permission.",
  byStatus: {
    400: "Check the fields.",
    409: "This value is already in use.",
  },
}

describe("apiErrorMessage", () => {
  it("uses a message mapped to the API status", () => {
    expect(apiErrorMessage(new ApiRequestError(400, "Backend detail"), options)).toBe("Check the fields.")
  })

  it("uses the fallback for unmapped API statuses", () => {
    expect(apiErrorMessage(new ApiRequestError(500, "Backend detail"), options)).toBe(options.fallback)
  })

  it("can preserve a shared message for every API error", () => {
    expect(
      apiErrorMessage(new ApiRequestError(503, "Unavailable"), { fallback: options.fallback, api: "API unavailable" }),
    ).toBe("API unavailable")
  })

  it("keeps import-specific messages for bad format, oversized files, and source mismatch", () => {
    const importOptions = {
      fallback: "Import format not recognized.",
      byStatus: { 413: "The file is too large.", 422: "The source does not match this version." },
    }
    expect(apiErrorMessage(new ApiRequestError(400, "Bad request"), importOptions)).toBe(importOptions.fallback)
    expect(apiErrorMessage(new ApiRequestError(415, "Unsupported"), importOptions)).toBe(importOptions.fallback)
    expect(apiErrorMessage(new ApiRequestError(413, "Too large"), importOptions)).toBe("The file is too large.")
    expect(apiErrorMessage(new ApiRequestError(422, "Mismatch"), importOptions)).toBe(
      "The source does not match this version.",
    )
  })

  it("keeps the judging validation message for unavailable judges or entries", () => {
    const message = "Check that judges and entries are available for this round."
    expect(
      apiErrorMessage(new ApiRequestError(422, "Invalid state"), { fallback: message, byStatus: { 422: message } }),
    ).toBe(message)
  })

  it("uses the session message for 401 and 403 errors", () => {
    expect(apiErrorMessage(new ApiRequestError(401, "Unauthorized"), options)).toBe(options.session)
    expect(apiErrorMessage(new ApiRequestError(403, "Forbidden"), options)).toBe(options.session)
  })

  it("prefers explicit status messages for session statuses when no session override is given", () => {
    expect(
      apiErrorMessage(new ApiRequestError(401, "Unauthorized"), {
        fallback: "Something went wrong.",
        byStatus: { 401: "Incorrect email or password." },
      }),
    ).toBe("Incorrect email or password.")
  })

  it("falls back to the standard message when no session message is supplied", () => {
    expect(apiErrorMessage(new ApiRequestError(401, "Unauthorized"), { fallback: options.fallback })).toBe(
      options.fallback,
    )
  })

  it("uses the fallback for non-API errors", () => {
    expect(apiErrorMessage(new Error("Unexpected"), options)).toBe(options.fallback)
    expect(apiErrorMessage(undefined, options)).toBe(options.fallback)
  })
})
