// @vitest-environment node

import assert from "node:assert/strict"

import { Window } from "happy-dom"
import { createServer } from "vite"
import { onTestFinished, test, vi } from "vitest"

import type { ProfileFieldsRequest } from "../src/api/generated/types.gen"

type ClientApi = typeof import("../src/api/client.ts")
const setup = async (): Promise<ClientApi> => {
  const dom = new Window({ url: "http://localhost" })
  Object.defineProperty(globalThis, "window", { value: dom, configurable: true })
  Object.defineProperty(globalThis, "document", { value: dom.document, configurable: true, writable: true })
  globalThis.sessionStorage = dom.sessionStorage
  globalThis.localStorage = dom.localStorage
  onTestFinished(() => dom.happyDOM.close())
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })

  const server = await createServer({
    server: { middlewareMode: true, preTransformRequests: false, ws: false },
    appType: "custom",
  })
  onTestFinished(() => server.close())
  return (await server.ssrLoadModule("/src/api/client.ts")) as ClientApi
}

const deferred = () => {
  let resolve = () => {}
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
const profileFields: ProfileFieldsRequest = {
  first_name: null,
  last_name: null,
  address: null,
  zip: null,
  city: null,
  phone: null,
  email: null,
}

test("parallel mutations share a CSRF request and cached token", async () => {
  const api = await setup()
  let csrfCalls = 0
  const gate = deferred()
  vi.stubGlobal("fetch", async (request: Request) => {
    const url = new URL(request.url)
    if (url.pathname.endsWith("/csrf")) {
      csrfCalls += 1
      await gate.promise
      return Response.json({ parameterName: "_csrf", headerName: "X-CSRF-TOKEN", token: "session-a" })
    }
    assert.equal(request.headers.get("X-CSRF-TOKEN"), "session-a")
    return new Response(null, { status: 204 })
  })

  const first = api.updateProfile({ body: profileFields, throwOnError: true })
  const second = api.logout({ throwOnError: true })
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.equal(csrfCalls, 1)
  gate.resolve()
  await Promise.all([first, second])
  assert.equal(csrfCalls, 1)
})

test("aborting one mutation does not cancel the shared CSRF request", async () => {
  const api = await setup()
  const gate = deferred()
  let csrfCalls = 0
  vi.stubGlobal("fetch", async (request: Request) => {
    const url = new URL(request.url)
    if (url.pathname.endsWith("/csrf")) {
      csrfCalls += 1
      await gate.promise
      return Response.json({ parameterName: "_csrf", headerName: "X-CSRF-TOKEN", token: "session-a" })
    }
    assert.equal(request.headers.get("X-CSRF-TOKEN"), "session-a")
    return new Response(null, { status: 204 })
  })

  const controller = new AbortController()
  const cancelled = api.updateProfile({ body: profileFields, signal: controller.signal, throwOnError: true })
  const surviving = api.updateProfile({ body: profileFields, throwOnError: true })
  await new Promise((resolve) => setTimeout(resolve, 0))
  controller.abort()
  gate.resolve()
  await assert.rejects(cancelled, { name: "AbortError" })
  await surviving
  assert.equal(csrfCalls, 1)
})

test("login and logout responses renew the cached CSRF token on success and failure", async () => {
  const api = await setup()
  let csrfCalls = 0
  let transitionCount = 0
  const transitionStatuses = [204, 401, 204, 500]
  vi.stubGlobal("fetch", async (request: Request) => {
    const url = new URL(request.url)
    if (url.pathname.endsWith("/csrf")) {
      csrfCalls += 1
      return Response.json({ parameterName: "_csrf", headerName: "X-CSRF-TOKEN", token: `session-${csrfCalls}` })
    }
    if (url.pathname.endsWith("/login") || url.pathname.endsWith("/logout")) {
      assert.equal(request.headers.get("X-CSRF-TOKEN"), `session-${csrfCalls}`)
      const status = transitionStatuses[transitionCount++]
      const response = new Response(null, { status })
      Object.defineProperty(response, "url", { value: url.href })
      return response
    }
    assert.equal(request.headers.get("X-CSRF-TOKEN"), `session-${csrfCalls}`)
    return new Response(null, { status: 204 })
  })

  const mutate = () => api.updateProfile({ body: profileFields, throwOnError: true })
  const attemptLogin = () => api.login({ body: { email: "a@example.test", password: "x" }, throwOnError: true })
  const attemptLogout = () => api.logout({ throwOnError: true })

  await mutate()
  assert.equal(csrfCalls, 1)
  await attemptLogin()
  assert.equal(csrfCalls, 1)
  await mutate()
  assert.equal(csrfCalls, 2)

  await assert.rejects(attemptLogin(), api.ApiRequestError)
  await mutate()
  assert.equal(csrfCalls, 3)

  await attemptLogout()
  await mutate()
  assert.equal(csrfCalls, 4)

  await assert.rejects(attemptLogout(), api.ApiRequestError)
  await mutate()
  assert.equal(csrfCalls, 5)
})

test("ApiRequestError preserves HTTP status and JSON error message", async () => {
  const api = await setup()
  vi.stubGlobal("fetch", async (request: Request) => {
    if (new URL(request.url).pathname.endsWith("/csrf")) {
      return Response.json({ parameterName: "_csrf", headerName: "X-CSRF-TOKEN", token: "session-a" })
    }
    return Response.json({ detail: "The entry is already published" }, { status: 409 })
  })

  await assert.rejects(api.updateProfile({ body: profileFields, throwOnError: true }), (failure: unknown) => {
    assert.ok(failure instanceof api.ApiRequestError)
    assert.equal(failure.status, 409)
    assert.equal(failure.message, "The entry is already published")
    return true
  })
})

test("ApiRequestError preserves plain text error messages", async () => {
  const api = await setup()
  vi.stubGlobal("fetch", async (request: Request) => {
    if (new URL(request.url).pathname.endsWith("/csrf")) {
      return Response.json({ parameterName: "_csrf", headerName: "X-CSRF-TOKEN", token: "session-a" })
    }
    return new Response("Import file is not recognized", { status: 415 })
  })

  await assert.rejects(api.updateProfile({ body: profileFields, throwOnError: true }), (failure: unknown) => {
    assert.ok(failure instanceof api.ApiRequestError)
    assert.equal(failure.status, 415)
    assert.equal(failure.message, "Import file is not recognized")
    return true
  })
})

test("normalizeApiError extracts a stable backend code and ignores malformed fields", async () => {
  const api = await setup()
  const error = await api.normalizeApiError(
    Response.json({ detail: "  Conflict  ", code: "ENTRY_PUBLISHED", errorCode: "ignored" }, { status: 409 }),
  )
  assert.equal(error.status, 409)
  assert.equal(error.message, "Conflict")
  assert.equal(error.code, "ENTRY_PUBLISHED")
})

test("normalizeApiError checks detail, message, then title and accepts errorCode", async () => {
  const api = await setup()
  const message = await api.normalizeApiError(
    Response.json({ message: " Message ", title: "Title", errorCode: "  PROFILE_INVALID " }, { status: 400 }),
  )
  assert.equal(message.message, "Message")
  assert.equal(message.code, "PROFILE_INVALID")

  const title = await api.normalizeApiError(Response.json({ title: "Title only", detail: 42 }, { status: 400 }))
  assert.equal(title.message, "Title only")

  const fallback = await api.normalizeApiError(
    Response.json({ detail: { field: "email" }, message: false }, { status: 400 }),
  )
  assert.equal(fallback.message, "API request failed (400)")
})

test("normalizeApiError supplies a status fallback for empty or unusable bodies", async () => {
  const api = await setup()
  const error = await api.normalizeApiError(new Response("{bad json", { status: 502 }))
  assert.equal(error.message, "{bad json")
  assert.equal(error.code, undefined)
  const empty = await api.normalizeApiError(new Response(null, { status: 503 }))
  assert.equal(empty.message, "API request failed (503)")
})
