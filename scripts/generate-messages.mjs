import { readFile, writeFile } from "node:fs/promises"

for (const language of ["en", "nb"]) {
  const source = new URL(`../src/i18n/catalog/${language}.json`, import.meta.url)
  const destination = new URL(`../src/i18n/${language}.ts`, import.meta.url)
  const catalog = JSON.parse(await readFile(source, "utf8"))
  await writeFile(destination, `export const ${language} = ${JSON.stringify(catalog, null, 2)} as const\n`)
}
