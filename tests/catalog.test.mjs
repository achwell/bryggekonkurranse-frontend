import assert from "node:assert/strict"
import { test } from "node:test"

import { createServer } from "vite"

test("frontend translation catalogs match their manifest", async () => {
  const server = await createServer({
    server: { middlewareMode: true, preTransformRequests: false, ws: false },
    appType: "custom",
  })
  try {
    const [{ en }, { nb }, { manifest }] = await Promise.all([
      server.ssrLoadModule("/src/i18n/en.ts"),
      server.ssrLoadModule("/src/i18n/nb.ts"),
      server.ssrLoadModule("/src/i18n/manifest.ts"),
    ])
    const frontendKeys = Object.keys(en).filter((key) => !key.startsWith("backend"))
    assert.deepEqual(frontendKeys, Object.keys(manifest))
    assert.deepEqual(Object.keys(nb).filter((key) => !key.startsWith("backend")), Object.keys(manifest))
    for (const key of Object.keys(manifest)) {
      for (const catalog of [en, nb]) {
        assert.ok(catalog[key].trim(), `empty translation: ${key}`)
        const parameters = [...new Set([...catalog[key].matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort()
        assert.deepEqual(parameters, manifest[key], `translation parameters: ${key}`)
      }
    }
  } finally {
    await server.close()
  }
})
