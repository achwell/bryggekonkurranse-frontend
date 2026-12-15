import assert from "node:assert/strict"
import { test } from "node:test"


import { JSDOM } from "jsdom"
import { createServer } from "vite"

const setup = async (context) => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" })
  globalThis.window = dom.window
  globalThis.document = dom.window.document
  globalThis.sessionStorage = dom.window.sessionStorage
  globalThis.localStorage = dom.window.localStorage
  context.after(() => dom.window.close())

  const server = await createServer({
    server: { middlewareMode: true, preTransformRequests: false, ws: false },
    appType: "custom",
  })
  context.after(() => server.close())
  const api = await server.ssrLoadModule("/src/api/client.ts")
  return api
}

const deferred = () => {
  let resolve
  const promise = new Promise((done) => {
    resolve = done
  })
  return { promise, resolve }
}

test("parallel mutations share a CSRF request and cached token", async (context) => {
  const api = await setup(context)
  let csrfCalls = 0
  const gate = deferred()
  context.mock.method(globalThis, "fetch", async (request) => {
    const url = new URL(request.url)
    if (url.pathname.endsWith("/csrf")) {
      csrfCalls += 1
      await gate.promise
      return Response.json({ parameterName: "_csrf", headerName: "X-CSRF-TOKEN", token: "session-a" })
    }
    assert.equal(request.headers.get("X-CSRF-TOKEN"), "session-a")
    return new Response(null, { status: 204 })
  })

  const first = api.updateProfile({ body: {}, throwOnError: true })
  const second = api.logout({ throwOnError: true })
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.equal(csrfCalls, 1)
  gate.resolve()
  await Promise.all([first, second])
  assert.equal(csrfCalls, 1)
})

test("aborting one mutation does not cancel the shared CSRF request", async (context) => {
  const api = await setup(context)
  const gate = deferred()
  let csrfCalls = 0
  context.mock.method(globalThis, "fetch", async (request) => {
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
  const cancelled = api.updateProfile({ body: {}, signal: controller.signal, throwOnError: true })
  const surviving = api.updateProfile({ body: {}, throwOnError: true })
  await new Promise((resolve) => setTimeout(resolve, 0))
  controller.abort()
  gate.resolve()
  await assert.rejects(cancelled, { name: "AbortError" })
  await surviving
  assert.equal(csrfCalls, 1)
})

test("login and logout responses renew the cached CSRF token on success and failure", async (context) => {
  const api = await setup(context)
  let csrfCalls = 0
  let transitionCount = 0
  const transitionStatuses = [204, 401, 204, 500]
  context.mock.method(globalThis, "fetch", async (request) => {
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

  const mutate = () => api.updateProfile({ body: {}, throwOnError: true })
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

test("ApiRequestError preserves HTTP status and JSON error message", async (context) => {
  const api = await setup(context)
  context.mock.method(globalThis, "fetch", async (request) => {
    if (new URL(request.url).pathname.endsWith("/csrf")) {
      return Response.json({ parameterName: "_csrf", headerName: "X-CSRF-TOKEN", token: "session-a" })
    }
    return Response.json({ detail: "The entry is already published" }, { status: 409 })
  })

  await assert.rejects(api.updateProfile({ body: {}, throwOnError: true }), (failure) => {
    assert.ok(failure instanceof api.ApiRequestError)
    assert.equal(failure.status, 409)
    assert.equal(failure.message, "The entry is already published")
    return true
  })
})

test("ApiRequestError preserves plain text error messages", async (context) => {
  const api = await setup(context)
  context.mock.method(globalThis, "fetch", async (request) => {
    if (new URL(request.url).pathname.endsWith("/csrf")) {
      return Response.json({ parameterName: "_csrf", headerName: "X-CSRF-TOKEN", token: "session-a" })
    }
    return new Response("Import file is not recognized", { status: 415 })
  })

  await assert.rejects(api.updateProfile({ body: {}, throwOnError: true }), (failure) => {
    assert.ok(failure instanceof api.ApiRequestError)
    assert.equal(failure.status, 415)
    assert.equal(failure.message, "Import file is not recognized")
    return true
  })
})
