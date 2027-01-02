import { defineConfig } from "vitest/config";

// The app build. Asset URLs are relative ("./"), so the built game runs from a
// file bundle (Capacitor) as well as from a server. The core-only library
// build from M1 is vite.core.config.ts.
export default defineConfig({
  base: "./",
  build: {
    target: "es2022",
    outDir: "dist",
    emptyOutDir: true,
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 900,
  },
  server: { host: "127.0.0.1", port: 5173, strictPort: true },
  preview: { host: "127.0.0.1", port: 4173, strictPort: true },
  test: {
    include: ["tests/**/*.test.ts"],
    // kamino-dev is a shared box: keep the worker count low.
    maxWorkers: 4,
    testTimeout: 120000,
    coverage: {
      provider: "v8",
      include: ["src/core/**/*.ts", "src/table/**/*.ts", "src/render/layout.ts", "src/input/gestures.ts", "src/theme/atlas.ts", "src/app/session.ts"],
      reporter: ["text"],
    },
  },
});
