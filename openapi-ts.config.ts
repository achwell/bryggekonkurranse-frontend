import { readFile } from "node:fs/promises"

import { defineConfig } from "@hey-api/openapi-ts"

const readOpenApi = async () => {
  const file = process.env.OPENAPI_FILE
  if (file) return JSON.parse(await readFile(file, "utf8"))

  const url = process.env.OPENAPI_URL ?? "http://127.0.0.1:8080/v3/api-docs"
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Kunne ikke hente OpenAPI fra ${url} (HTTP ${response.status})`)
  }
  return response.json()
}

export const openApiConfig = defineConfig(async () => {
  const document = await readOpenApi()
  // The backend may advertise a local development address. The browser uses its own origin.
  delete document.servers

  return {
    input: document,
    output: "src/api/generated",
    plugins: [
      { name: "@hey-api/client-fetch", baseUrl: false },
      "@hey-api/typescript",
      "@hey-api/sdk",
      {
        name: "zod",
        dates: {
          offset: true,
        },
      },
    ] as const,
  }
})

export default openApiConfig
