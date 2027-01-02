import { defineConfig } from "vite";

// src/core built alone as a library, to prove it bundles with no app around
// it and to report its size. `pnpm build:core`.
export default defineConfig({
  build: {
    target: "es2022",
    lib: {
      entry: "src/core/index.ts",
      formats: ["es"],
      fileName: "heavenly-hand-core",
    },
    outDir: "dist-core",
    emptyOutDir: true,
  },
});
