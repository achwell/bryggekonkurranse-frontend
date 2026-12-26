// @vitest-environment node

import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"

import { test } from "vitest"

const frontendRoot = new URL("../", import.meta.url)

test("Vite HTTP status routes use the same paths as the React router", async () => {
  const [pathsSource, routerSource, viteSource] = await Promise.all([
    readFile(new URL("src/app/paths.ts", frontendRoot), "utf8"),
    readFile(new URL("src/app/router.tsx", frontendRoot), "utf8"),
    readFile(new URL("vite.config.ts", frontendRoot), "utf8"),
  ])

  const declaredPaths = new Map(
    [...pathsSource.matchAll(/^\s+(\w+):\s+"([^"]+)"/gm)].map((match) => [match[1], match[2]]),
  )
  const referencedPaths = [...routerSource.matchAll(/path:\s*paths\.(\w+)/g)].map((match) => match[1])
  const viteImportsSharedRoutes = /import\s+\{\s*browserRoutePaths\s*\}\s+from\s+["']\.\/src\/app\/paths\.ts["']/.test(
    viteSource,
  )

  assert.ok(viteImportsSharedRoutes, "Vite must import the shared browser route paths")
  assert.match(viteSource, /new Set\(browserRoutePaths\)/)
  assert.deepEqual(
    referencedPaths.filter((name) => !declaredPaths.has(name)),
    [],
  )
  assert.ok([...declaredPaths.values()].includes("/404"), "the explicit not-found route must have an HTTP status entry")
})
