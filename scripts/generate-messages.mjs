import { readFile, writeFile } from "node:fs/promises"
import { resolve } from "node:path"

const catalogDirectory = process.env.CATALOG_DIR
if (!catalogDirectory) throw new Error("Set CATALOG_DIR to the backend i18n resource directory")

const flatten = (node, result = {}) => {
  for (const [key, value] of Object.entries(node)) {
    if (typeof value === "string") {
      if (key in result) throw new Error(`Duplicate translation key: ${key}`)
      result[key] = value
    } else if (value && typeof value === "object" && !Array.isArray(value)) {
      flatten(value, result)
    } else {
      throw new Error(`Invalid translation: ${key}`)
    }
  }
  return Object.fromEntries(Object.entries(result).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}

const catalogs = {}
const sources = {}
for (const language of ["en", "nb"]) {
  const source = resolve(catalogDirectory, `${language}.json`)
  sources[language] = JSON.parse(await readFile(source, "utf8"))
  const catalog = flatten(sources[language])
  catalogs[language] = catalog
}

const checkStructure = (english, norwegian, path = "") => {
  const englishKeys = Object.keys(english).sort()
  const norwegianKeys = Object.keys(norwegian).sort()
  if (JSON.stringify(englishKeys) !== JSON.stringify(norwegianKeys))
    throw new Error(`Catalog structure differs: ${path}`)
  for (const key of englishKeys) {
    if (typeof english[key] !== typeof norwegian[key]) throw new Error(`Catalog structure differs: ${path}${key}`)
    if (typeof english[key] !== "string") checkStructure(english[key], norwegian[key], `${path}${key}.`)
  }
}
checkStructure(sources.en, sources.nb)
const keys = Object.keys(catalogs.en)
if (JSON.stringify(keys) !== JSON.stringify(Object.keys(catalogs.nb))) throw new Error("Catalog keys do not match")
const parameters = (message) => [...new Set([...message.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort()
const parametersByKey = Object.fromEntries(keys.map((key) => [key, parameters(catalogs.en[key])]))
for (const key of keys) {
  if (JSON.stringify(parametersByKey[key]) !== JSON.stringify(parameters(catalogs.nb[key]))) {
    throw new Error(`Catalog parameters do not match: ${key}`)
  }
}
const manifest = Object.fromEntries(Object.entries(parametersByKey).filter(([key]) => !key.startsWith("backend")))
for (const language of ["en", "nb"]) {
  const destination = new URL(`../src/i18n/${language}.ts`, import.meta.url)
  await writeFile(destination, `export const ${language} = ${JSON.stringify(catalogs[language], null, 2)} as const\n`)
}
await writeFile(
  new URL("../src/i18n/manifest.ts", import.meta.url),
  `export const manifest: Record<string, string[]> = ${JSON.stringify(manifest, null, 2)}\n`,
)
