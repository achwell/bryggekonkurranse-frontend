import { readFile } from "node:fs/promises"
import { resolve } from "node:path"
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

const browserRoutes = new Set([
  "/",
  "/innlogging",
  "/glemt-passord",
  "/tilbakestill-passord",
  "/registrering",
  "/organisasjon/opprett",
  "/brukeradministrasjon",
  "/organisasjoner",
  "/konkurranser",
  "/typedefinisjoner",
  "/min-konto",
  "/401",
  "/403",
  "/404",
])

const statusForPath = (pathname: string) => {
  if (pathname === "/401") return 401
  if (pathname === "/403") return 403
  if (pathname === "/404" || !browserRoutes.has(pathname)) return 404
  return 200
}

const isBrowserRouteRequest = (method: string | undefined, pathname: string) =>
  (method === "GET" || method === "HEAD") &&
  !pathname.startsWith("/api/") &&
  !pathname.startsWith("/swagger-ui") &&
  !pathname.startsWith("/v3/api-docs") &&
  !pathname.startsWith("/@") &&
  !pathname.startsWith("/node_modules/") &&
  !/\.[^/]+$/.test(pathname)

const httpStatusPages = () => ({
  name: "browser-route-http-status",
  configureServer(server: import("vite").ViteDevServer) {
    server.middlewares.use(async (request, response, next) => {
      const url = request.url ?? "/"
      const pathname = new URL(url, "http://localhost").pathname
      if (!isBrowserRouteRequest(request.method, pathname)) return next()
      const status = statusForPath(pathname)
      try {
        const html =
          request.method === "HEAD"
            ? ""
            : await server.transformIndexHtml(url, await readFile(resolve(server.config.root, "index.html"), "utf8"))
        response.statusCode = status
        response.setHeader("Content-Type", "text/html; charset=utf-8")
        response.end(html)
      } catch (error) {
        next(error)
      }
    })
  },
  configurePreviewServer(server: import("vite").PreviewServer) {
    server.middlewares.use(async (request, response, next) => {
      const url = request.url ?? "/"
      const pathname = new URL(url, "http://localhost").pathname
      if (!isBrowserRouteRequest(request.method, pathname)) return next()
      const status = statusForPath(pathname)
      try {
        const html =
          request.method === "HEAD" ? "" : await readFile(resolve(server.config.root, "dist/index.html"), "utf8")
        response.statusCode = status
        response.setHeader("Content-Type", "text/html; charset=utf-8")
        response.end(html)
      } catch (error) {
        next(error)
      }
    })
  },
})

export const viteConfig = defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  plugins: [httpStatusPages(), react(), babel({ presets: [reactCompilerPreset()] }), tailwindcss()],
  server: localServer,
  preview: localServer,
})

export default viteConfig
