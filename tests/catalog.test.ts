// @vitest-environment node

import assert from "node:assert/strict"

import { createServer } from "vite"
import { test } from "vitest"

import { flattenCatalog, readCatalog } from "../scripts/message-catalogs.mjs"

test("frontend translation catalogs match their manifest", async () => {
  const server = await createServer({
    server: { middlewareMode: true, preTransformRequests: false, ws: false },
    appType: "custom",
  })
  try {
    const [english, norwegian, { manifest }] = await Promise.all([
      readCatalog("en"),
      readCatalog("nb"),
      server.ssrLoadModule("/src/i18n/manifest.ts"),
    ])
    const en = flattenCatalog(english)
    const nb = flattenCatalog(norwegian)
    assert.deepEqual(Object.keys(en), Object.keys(nb))
    const frontendKeys = Object.keys(en).filter((key) => !key.startsWith("backend"))
    assert.deepEqual(frontendKeys, Object.keys(manifest))
    const parameters = (message: string) =>
      [...new Set([...message.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort()
    for (const key of Object.keys(en)) {
      assert.ok(en[key].trim() && nb[key].trim(), `empty translation: ${key}`)
      const englishParameters = parameters(en[key])
      assert.deepEqual(parameters(nb[key]), englishParameters, `translation parameters: ${key}`)
      if (Object.hasOwn(manifest, key))
        assert.deepEqual(manifest[key], englishParameters, `manifest parameters: ${key}`)
    }
  } finally {
    await server.close()
  }
})
