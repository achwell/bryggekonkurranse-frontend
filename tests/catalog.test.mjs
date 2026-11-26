import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { resolve } from "node:path"
import { test } from "node:test"

import { createServer } from "vite"

test("generated TypeScript catalogs match the backend JSON catalogs", async () => {
  const directory = process.env.CATALOG_DIR
  assert.ok(directory, "Set CATALOG_DIR to the backend i18n resource directory")
  const server = await createServer({
    server: { middlewareMode: true, preTransformRequests: false, ws: false },
    appType: "custom",
  })
  try {
    for (const language of ["en", "nb"]) {
      const catalog = await server.ssrLoadModule(`/src/i18n/${language}.ts`)
      const shared = JSON.parse(await readFile(resolve(directory, `${language}.json`), "utf8"))
      const { installMessages } = await server.ssrLoadModule("/src/i18n/messages.ts")
      installMessages(language, shared)
      const flatten = (node) =>
        Object.fromEntries(
          Object.entries(node).flatMap(([key, value]) =>
            typeof value === "string" ? [[key, value]] : Object.entries(flatten(value)),
          ),
        )
      assert.deepEqual(catalog[language], flatten(shared))
    }
  } finally {
    await server.close()
  }
})
