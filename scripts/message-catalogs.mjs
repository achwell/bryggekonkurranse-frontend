import { readFile } from "node:fs/promises"
import { resolve } from "node:path"

const catalogDirectory = process.env.CATALOG_DIR
const defaultDirectory = new URL("../../backend/src/main/resources/i18n/", import.meta.url)

export const readCatalog = async (language) => {
  const filename = `${language}.json`
  const source = catalogDirectory ? resolve(catalogDirectory, filename) : new URL(filename, defaultDirectory)
  return JSON.parse(await readFile(source, "utf8"))
}

export const flattenCatalog = (catalog) => {
  const result = Object.create(null)
  const collect = (node) => {
    for (const [key, value] of Object.entries(node)) {
      if (typeof value === "string") {
        if (key in result) throw new Error(`Duplicate translation key: ${key}`)
        result[key] = value
      } else if (value && typeof value === "object" && !Array.isArray(value)) {
        collect(value)
      } else {
        throw new Error(`Invalid translation: ${key}`)
      }
    }
  }
  collect(catalog)
  return Object.fromEntries(Object.entries(result).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}
