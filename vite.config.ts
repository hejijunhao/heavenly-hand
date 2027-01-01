import { defineConfig } from "vitest/config";

// M1 builds src/core as a library, to prove it bundles with no app around it
// and to report its size. M2 switches this to the app build.
export default defineConfig({
  build: {
    target: "es2022",
    lib: {
      entry: "src/core/index.ts",
      formats: ["es"],
      fileName: "heavenly-hand-core",
    },
    outDir: "dist",
    emptyOutDir: true,
  },
  test: {
    include: ["tests/**/*.test.ts"],
    // kamino-dev is a shared box: keep the worker count low.
    maxWorkers: 4,
    testTimeout: 120000,
    coverage: {
      provider: "v8",
      include: ["src/core/**/*.ts"],
      reporter: ["text"],
    },
  },
});
