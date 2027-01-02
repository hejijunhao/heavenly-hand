import { readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";
import type { Plugin } from "vite";

// The boot screen shows 天胡 before any script or font has loaded, so the two
// outlines are written into index.html at build time (from assets/ui/glyphs.json).
function bootMark(): Plugin {
  return {
    name: "heavenly-hand-boot-mark",
    transformIndexHtml(html: string): string {
      const glyphs = JSON.parse(readFileSync(new URL("./assets/ui/glyphs.json", import.meta.url), "utf8")).glyphs;
      const paths = '<path transform="translate(-520 0)" d="' + glyphs["天"].d + '"/><path transform="translate(520 0)" d="' + glyphs["胡"].d + '"/>';
      const mark = '<svg viewBox="-1060 -540 2120 1080" aria-hidden="true" fill="currentColor" style="width:120px">' + paths + "</svg>";
      return html.replace("<!--boot-mark-->", mark);
    },
  };
}

// The app build. Asset URLs are relative ("./"), so the built game runs from a
// file bundle (Capacitor) as well as from a server. The core-only library
// build from M1 is vite.core.config.ts.
export default defineConfig({
  base: "./",
  plugins: [bootMark()],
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
