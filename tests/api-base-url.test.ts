import assert from "node:assert/strict"
import { afterAll, beforeAll, test } from "vitest"

import { createServer } from "vite"

let server: Awaited<ReturnType<typeof createServer>>
let getApiBaseUrl: typeof import("../src/api/apiBaseUrl.ts").getApiBaseUrl

beforeAll(async () => {
  server = await createServer({
    server: { middlewareMode: true, preTransformRequests: false, ws: false },
    appType: "custom",
  })
  ;({ getApiBaseUrl } = await server.ssrLoadModule("/src/api/apiBaseUrl.ts"))
})

afterAll(async () => {
  await server?.close()
})

test("uses the local frontend origin so Vite can proxy API calls to localhost:8080", () => {
  assert.equal(
    getApiBaseUrl({ hostname: "localhost", origin: "http://localhost:5173", protocol: "http:" }),
    "http://localhost:5173",
  )
})

test("uses port 9090 for the test backend", () => {
  assert.equal(
    getApiBaseUrl({
      hostname: "test.bryggerkonkurranse.no",
      origin: "https://test.bryggerkonkurranse.no",
      protocol: "https:",
    }),
    "https://test.bryggerkonkurranse.no:9090",
  )
})

test("uses port 8080 for the production backend", () => {
  assert.equal(
    getApiBaseUrl({
      hostname: "bryggerkonkurranse.no",
      origin: "https://bryggerkonkurranse.no",
      protocol: "https:",
    }),
    "https://bryggerkonkurranse.no:8080",
  )
})

test("keeps the current origin for other hosts", () => {
  assert.equal(
    getApiBaseUrl({ hostname: "preview.example.com", origin: "https://preview.example.com:444", protocol: "https:" }),
    "https://preview.example.com:444",
  )
})
