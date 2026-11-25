import { fileURLToPath } from "node:url"

import babel from "@rolldown/plugin-babel"
import tailwindcss from "@tailwindcss/vite"
import react, { reactCompilerPreset } from "@vitejs/plugin-react"
import { defineConfig } from "vite"

const localServer = {
  port: 5173,
  strictPort: true,
  proxy: Object.fromEntries(["/api", "/swagger-ui", "/v3/api-docs"].map((path) => [path, "http://127.0.0.1:8080"])),
}

export const viteConfig = defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  plugins: [react(), babel({ presets: [reactCompilerPreset()] }), tailwindcss()],
  server: localServer,
  preview: localServer,
})

export default viteConfig
