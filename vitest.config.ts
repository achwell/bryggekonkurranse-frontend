import { mergeConfig } from "vite"
import { defineConfig } from "vitest/config"

import viteConfig from "./vite.config.ts"

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: "happy-dom",
      maxWorkers: 4,
      exclude: ["**/node_modules/**", "**/dist/**", "tests/competition-lifecycle.spec.ts"],
    },
  }),
)
